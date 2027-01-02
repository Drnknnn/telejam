import {
  BEAT_TOLERANCE,
  IDLE,
  MAX_GUESTS,
  expectedPosition,
  parseFilmLink,
  playsInLobby,
  roomRank,
  type Ban,
  type ChatMessage,
  type ChatModes,
  type ClientKind,
  type ClientMessage,
  type DiscordState,
  type Guest,
  type Headcount,
  type Live,
  type Member,
  type Playback,
  type Provider,
  type ServerMessage,
  type StaffRole,
  type UserCard,
} from "@flickmates/shared";

export interface RoomUser {
  id: string;
  name: string;
  username: string;
  color: string;
  image: string | null;
}

export interface RoomSeed {
  sessionId: string;
  title: string;
  filmTitle: string;
  provider: Provider;
  url: string | null;
  onYoutube?: boolean;
  hostId: string;
  mods: string[];
  /** Team von TeleJam, nach Kennung */
  staff?: Record<string, StaffRole>;
  /** Wer in diesem Jam mitreden darf */
  guests: { id: string; name: string }[];
  bans: (Ban & { userId: string })[];
  modes: ChatModes;
  playback: Playback | null;
  messages: ChatMessage[];
  ice: RTCIceServer[];
  /** Dauerkino: Das Programm läuft von selbst, es gibt keinen Host und keinen Raum auf Discord. */
  auto?: boolean;
}

/** Ein Eingriff der Moderation. Er gilt für den ganzen Kanal, also für alle offenen Räume des Hosts. */
export type ModEntry = { hostId: string; byId: string } & (
  | { action: "delete"; userId: string; messageId: string }
  | { action: "clear"; sessionId: string }
  | { action: "ban"; userId: string; minutes: number | null; until: number | null; reason: string | null }
  | { action: "unban" | "mod" | "unmod"; userId: string }
  | { action: "modes"; modes: ChatModes }
);

/** Alles, was ein Raum dauerhaft festhält. In Tests durch einen Speicher im RAM ersetzt. */
export interface RoomStore {
  load(sessionId: string): Promise<RoomSeed | null>;
  addMessage(sessionId: string, message: ChatMessage): Promise<void>;
  deleteMessage(sessionId: string, id: string): Promise<void>;
  moderate(entry: ModEntry): Promise<void>;
  card(hostId: string, sessionId: string, userId: string, withHistory: boolean): Promise<UserCard | null>;
  isFollower(hostId: string, userId: string): Promise<boolean>;
  savePlayback(sessionId: string, playback: Playback): Promise<void>;
  saveContent(sessionId: string, url: string, onYoutube: boolean): Promise<void>;
  saveGuests(sessionId: string, userIds: string[]): Promise<void>;
  end(sessionId: string): Promise<void>;
}

export interface Peer {
  id: string;
  user: RoomUser;
  client: ClientKind;
  /** false = will keine schwebenden Reaktionen sehen */
  showReactions?: boolean;
  send(message: ServerMessage): void;
  close(): void;
}

interface Seat extends Peer {
  since: number;
  /** Hat das Plugin hier einen Film-Tab offen? */
  filmTab: boolean;
  recent: number[];
  lookups: number[];
}

export interface NextFilm {
  title: string;
  /** Fehlt er, bleibt der bisherige. */
  filmTitle?: string;
  url: string;
  playback: Playback;
}

/** Wer gerade in welchem Raum sitzt, für die Räume auf Discord. */
export interface Seating {
  sessionId: string;
  title: string;
  hostId: string;
  /** Person und Zeitpunkt, seit dem sie hier ist. Bei mehreren Verbindungen zählt die neueste. */
  users: Map<string, number>;
  banned: Set<string>;
  /** Darf neben dem Host sprechen */
  guests: string[];
}

/** Erfährt, was in den Räumen passiert, und steuert den eigenen Stand zu Discord bei. */
export interface RoomObserver {
  changed(): void;
  ended(sessionId: string): void;
  removed(userId: string): void;
  discordFor(userId: string, room: Pick<Seating, "sessionId" | "hostId" | "guests">): DiscordState | null;
}

const MESSAGE_HISTORY = 100;

const lengthLabel = (minutes: number) => {
  const known: Record<number, string> = { 60: "1 Stunde", 1440: "24 Stunden" };
  return known[minutes] ?? (minutes % 1440 === 0 ? `${minutes / 1440} Tage` : `${minutes} Minuten`);
};

/** Ab so vielen Leuten geht nur noch ein Ausschnitt der Zuschauerliste hinaus. */
export const CROWD = 60;

export class Room {
  private seats = new Map<string, Seat>();
  private playback: Playback;
  private live: Live = { conn: null, audio: false, video: false };
  private messages: ChatMessage[];
  private mods: Set<string>;
  private staff: Record<string, StaffRole>;
  private guests: Map<string, Guest>;
  private bans: Map<string, Ban>;
  private modes: ChatModes;
  /** Letzte Nachricht je Person, für den langsamen Modus */
  private lastChat = new Map<string, number>();
  /** Nachrichten, die wegen Anti-Spoiler noch nicht alle sehen */
  private waiting: Set<string>;
  private timer: NodeJS.Timeout | undefined;
  private crowdTimer: NodeJS.Timeout | undefined;
  private url: string | null;
  private onYoutube: boolean;

  constructor(
    private seed: RoomSeed,
    private store: RoomStore,
    private onEmpty: () => void,
    /** Speichert einen Eingriff und trägt ihn in alle Räume des Kanals. */
    private moderate: (entry: ModEntry) => Promise<void>,
    private now: () => number = Date.now,
    private observer: () => RoomObserver | null = () => null,
  ) {
    this.playback = seed.playback ?? IDLE;
    this.messages = seed.messages.slice(-MESSAGE_HISTORY);
    this.url = seed.url;
    this.onYoutube = Boolean(seed.onYoutube);
    this.mods = new Set(seed.mods);
    this.staff = seed.staff ?? {};
    this.guests = new Map(seed.guests.map((g) => [g.id, { ...g, asked: false }]));
    this.bans = new Map(seed.bans.map(({ userId, ...ban }) => [userId, ban]));
    this.modes = seed.modes;
    // Nach einem Neustart weiter zurückhalten, was noch nicht alle sehen durften.
    this.waiting = new Set(this.messages.filter((m) => !this.inTeam(m.userId) && this.dueIn(m) > 0).map((m) => m.id));
  }

  get hostId() {
    return this.seed.hostId;
  }

  get auto() {
    return Boolean(this.seed.auto);
  }

  /** Hier läuft der Film, von hier führt der Host. */
  private get playerClient(): ClientKind {
    return playsInLobby(this.seed.provider, this.onYoutube) ? "web" : "ext";
  }

  get size() {
    return new Set([...this.seats.values()].map((s) => s.user.id)).size;
  }

  /** Sitzt hier jemand, auf den das Merkmal zutrifft? */
  has(test: (userId: string) => boolean) {
    return [...this.seats.values()].some((s) => test(s.user.id));
  }

  seating(): Seating {
    const users = new Map<string, number>();
    for (const { user, since } of this.seats.values()) users.set(user.id, Math.max(since, users.get(user.id) ?? 0));
    const { sessionId, title, hostId } = this.seed;
    return { sessionId, title, hostId, users, banned: new Set([...users.keys()].filter((id) => this.banOf(id))), guests: this.speaking() };
  }

  tell(userId: string, message: ServerMessage) {
    for (const seat of this.seats.values()) if (seat.user.id === userId) seat.send(message);
  }

  join(peer: Peer) {
    this.release();
    this.seats.set(peer.id, { ...peer, since: this.now(), filmTab: false, recent: [], lookups: [] });
    peer.send({
      type: "welcome",
      conn: peer.id,
      you: peer.user.id,
      now: this.now(),
      room: {
        sessionId: this.seed.sessionId,
        title: this.seed.title,
        filmTitle: this.seed.filmTitle,
        provider: this.seed.provider,
        url: this.url,
        onYoutube: this.onYoutube,
        hostId: this.seed.hostId,
        mods: [...this.mods],
        staff: this.staff,
        guests: this.guestsFor(peer.user.id),
        modes: this.modes,
        ban: this.banOf(peer.user.id),
        playback: this.playback,
        live: this.live,
        filmTab: this.hasFilmTab(peer.user.id),
        ...this.crowd(),
        messages: this.messages.filter((m) => this.sees(peer.user.id, m)).map((m) => this.marked(m)),
        ice: this.seed.ice,
        discord: (!this.seed.auto && this.observer()?.discordFor(peer.user.id, { ...this.seed, guests: this.speaking() })) || null,
        auto: this.seed.auto,
      },
    });
    this.broadcastMembers();
  }

  leave(conn: string) {
    const seat = this.seats.get(conn);
    if (!seat) return;
    this.seats.delete(conn);
    if (seat.filmTab) this.tellFilmTab(seat.user.id);
    if (this.live.conn === conn) this.setLive({ conn: null, audio: false, video: false });
    else if (this.live.conn) this.sendTo(this.live.conn, { type: "rtc.leave", from: conn });
    this.broadcastMembers();
    if (this.seats.size) return;
    clearTimeout(this.timer);
    this.onEmpty();
  }

  async handle(conn: string, message: ClientMessage) {
    const seat = this.seats.get(conn);
    if (!seat) return;
    const isHost = seat.user.id === this.seed.hostId;
    const isTeam = this.inTeam(seat.user.id);
    if (message.type.startsWith("host.") && !isHost) return;
    if (message.type.startsWith("mod.") && !isTeam) return;
    const by = { hostId: this.seed.hostId, byId: seat.user.id };

    switch (message.type) {
      case "ping":
        return seat.send({ type: "pong", t: message.t, now: this.now() });

      case "chat": {
        const refuse = (text: string) => seat.send({ type: "notice", text, draft: message.text });
        if (this.banOf(seat.user.id)) return refuse("Du bist in diesem Chat gesperrt.");
        if (!isTeam && this.modes.followersOnly && !(await this.store.isFollower(this.seed.hostId, seat.user.id)))
          return refuse("Gerade können nur Follower schreiben.");
        const wait = (this.lastChat.get(seat.user.id) ?? -Infinity) + this.modes.slow * 1000 - this.now();
        if (!isTeam && wait > 0) return refuse(`Langsamer Modus: noch ${Math.ceil(wait / 1000)} Sek.`);
        if (!this.allow(seat.recent, 6)) return refuse("Nicht so schnell.");
        this.lastChat.set(seat.user.id, this.now());
        const chat: ChatMessage = {
          id: crypto.randomUUID(),
          userId: seat.user.id,
          name: seat.user.name,
          color: seat.user.color,
          isHost,
          text: message.text,
          at: this.now(),
        };
        if (!isTeam && this.modes.delay) this.waiting.add(chat.id);
        this.messages = [...this.messages, chat].slice(-MESSAGE_HISTORY - this.waiting.size);
        for (const s of this.seats.values())
          if (this.sees(s.user.id, chat)) s.send({ type: "chat", message: this.marked(chat) });
        this.release();
        return this.store.addMessage(this.seed.sessionId, chat);
      }

      case "chat.delete": {
        const target = this.messages.find((m) => m.id === message.id);
        if (!target) return;
        if (target.userId !== seat.user.id) {
          if (!this.outranks(seat.user.id, target.userId)) return;
          return this.moderate({ ...by, action: "delete", userId: target.userId, messageId: target.id });
        }
        this.dropMessage(target.id);
        return this.store.deleteMessage(this.seed.sessionId, target.id);
      }

      case "user.card":
        if (this.allow(seat.lookups, 10)) await this.sendCard(seat, message.userId);
        return;

      case "mod.ban": {
        const { userId, minutes } = message;
        // Im eigenen Kanal lässt sich der Host nicht sperren. Dafür gibt es die Sperre des Kontos.
        if (userId === this.seed.hostId || !this.outranks(seat.user.id, userId)) return;
        const name = this.nameOf(userId);
        const until = minutes === null ? null : this.now() + minutes * 60_000;
        await this.moderate({ ...by, action: "ban", userId, minutes, until, reason: message.reason || null });
        this.tellTeam(`${seat.user.name} hat ${name} ${minutes === null ? "dauerhaft" : `für ${lengthLabel(minutes)}`} gesperrt.`);
        return this.sendCard(seat, userId);
      }

      case "mod.unban":
        if (!this.banOf(message.userId)) return;
        await this.moderate({ ...by, action: "unban", userId: message.userId });
        this.tellTeam(`${seat.user.name} hat die Sperre von ${this.nameOf(message.userId)} aufgehoben.`);
        return this.sendCard(seat, message.userId);

      case "mod.clear":
        return this.moderate({ ...by, action: "clear", sessionId: this.seed.sessionId });

      case "mod.modes": {
        const { slow, followersOnly, delay } = message;
        return this.moderate({ ...by, action: "modes", modes: { slow, followersOnly, delay } });
      }

      case "host.mod":
        if (message.userId === this.seed.hostId || message.mod === this.mods.has(message.userId)) return;
        await this.moderate({ ...by, action: message.mod ? "mod" : "unmod", userId: message.userId });
        this.tellTeam(`${this.nameOf(message.userId)} ist ${message.mod ? "jetzt" : "nicht mehr"} Mod.`);
        return this.sendCard(seat, message.userId);

      case "host.guest": {
        const { userId } = message;
        const name = this.nameOf(userId);
        if (!message.guest) {
          if (!this.guests.has(userId)) return;
          this.tell(userId, { type: "notice", text: this.guests.get(userId)!.asked ? "Die Anfrage zum Mitreden ist zurückgezogen." : "Du redest nicht mehr mit." });
          return this.dropGuest(userId);
        }
        // Ohne Discord gibt es keinen Raum, in dem jemand mitreden könnte.
        if (userId === this.seed.hostId || this.guests.has(userId) || !this.observer()) return;
        const refuse = (text: string) => seat.send({ type: "notice", text });
        if (!this.allow(seat.recent, 6)) return refuse("Nicht so schnell.");
        if (!this.has((id) => id === userId)) return refuse(`${name} ist gerade nicht in der Lobby.`);
        if (this.banOf(userId)) return refuse(`${name} ist in deinem Kanal gesperrt.`);
        if (this.guests.size >= MAX_GUESTS) return refuse(`Mehr als ${MAX_GUESTS} Gäste gehen nicht.`);
        this.guests.set(userId, { id: userId, name, asked: true });
        return this.tellGuests();
      }

      case "guest.speak": {
        const guest = this.guests.get(seat.user.id);
        if (!guest || (message.speak && !guest.asked)) return;
        const text = message.speak ? "redet jetzt mit" : guest.asked ? "möchte gerade nicht mitreden" : "redet nicht mehr mit";
        this.tell(this.seed.hostId, { type: "notice", text: `${seat.user.name} ${text}.` });
        if (!message.speak) return this.dropGuest(guest.id);
        this.guests.set(guest.id, { ...guest, asked: false });
        return this.saveGuests();
      }

      case "reaction":
        if (!this.banOf(seat.user.id) && this.allow(seat.recent, 6))
          for (const s of this.seats.values())
            if (s.showReactions !== false) s.send({ type: "reaction", userId: seat.user.id, emoji: message.emoji });
        return;

      case "player":
        // Für andere ist das uninteressant. Nur die eigene Lobby-Seite muss wissen, ob der Film-Tab offen ist.
        if (seat.client !== "ext" || seat.filmTab === (message.state !== "none")) return;
        seat.filmTab = !seat.filmTab;
        return this.tellFilmTab(seat.user.id);

      case "host.start":
        if (!this.url) return seat.send({ type: "notice", text: "Es fehlt noch der Link zum Film." });
        return this.setPlayback(
          { started: true, playing: true, position: 0, at: this.now() + message.delay * 1000 },
          null,
        );

      case "host.playback": {
        // Nur der echte Film-Player führt, und erst nach dem Countdown.
        if (seat.client !== this.playerClient || !this.playback.started || this.now() < this.playback.at) return;
        const at = Math.min(this.now(), Math.max(this.now() - 5000, message.at));
        const next: Playback = { started: true, playing: message.playing, position: message.position, at };
        if (message.beat && next.playing === this.playback.playing) {
          const drift = expectedPosition(next, at) - expectedPosition(this.playback, at);
          if (Math.abs(drift) < BEAT_TOLERANCE) return;
        }
        return this.setPlayback(next, conn);
      }

      case "host.control": {
        if (!this.playback.started) return;
        const now = this.now();
        return this.setPlayback(
          { started: true, playing: message.playing, position: expectedPosition(this.playback, now), at: now },
          null,
        );
      }

      case "host.content": {
        const link = parseFilmLink(message.url);
        const onYoutube = link?.provider === "youtube" && Boolean(message.onYoutube);
        if (!link || link.provider !== this.seed.provider || (link.url === this.url && onYoutube === this.onYoutube)) return;
        this.url = link.url;
        this.onYoutube = onYoutube;
        this.broadcast({ type: "content", url: link.url, onYoutube });
        return this.store.saveContent(this.seed.sessionId, link.url, onYoutube);
      }

      case "host.live":
        // Gesendet wird aus dem Studio auf der Webseite, dort liegt die Mikrofon-Freigabe.
        if (seat.client !== "web") return;
        if (!message.audio && !message.video) {
          if (this.live.conn === conn) this.setLive({ conn: null, audio: false, video: false });
          return;
        }
        return this.setLive({ conn, audio: message.audio, video: message.video });

      case "host.end":
        return this.end();

      case "rtc.want":
      case "rtc.leave":
        if (this.live.conn && this.live.conn !== conn) this.sendTo(this.live.conn, { type: message.type, from: conn });
        return;

      case "rtc.signal":
        // Zuschauer erreichen nur den Host, nie sich gegenseitig.
        if (conn === this.live.conn || message.to === this.live.conn)
          this.sendTo(message.to, { type: "rtc.signal", from: conn, data: message.data });
        return;
    }
  }

  /** Trägt einen gespeicherten Eingriff in diesen Raum. */
  apply(entry: ModEntry) {
    switch (entry.action) {
      case "delete":
        return this.dropMessage(entry.messageId);
      case "clear":
        if (entry.sessionId === this.seed.sessionId) this.clearMessages(null);
        return;
      case "ban":
        this.bans.set(entry.userId, { until: entry.until, reason: entry.reason });
        this.clearMessages(entry.userId);
        this.setMod(entry.userId, false);
        this.dropGuest(entry.userId);
        return this.tellBan(entry.userId);
      case "unban":
        this.bans.delete(entry.userId);
        return this.tellBan(entry.userId);
      case "mod":
        if (this.bans.delete(entry.userId)) this.tellBan(entry.userId);
        return this.setMod(entry.userId, true);
      case "unmod":
        return this.setMod(entry.userId, false);
      case "modes":
        this.modes = entry.modes;
        this.broadcast({ type: "modes", modes: entry.modes });
        return this.release();
    }
  }

  async end() {
    clearTimeout(this.timer);
    this.broadcast({ type: "ended" });
    await this.store.end(this.seed.sessionId);
    for (const seat of [...this.seats.values()]) {
      this.seats.delete(seat.id);
      seat.close();
    }
    this.onEmpty();
    this.observer()?.ended(this.seed.sessionId);
  }

  updateUser(user: RoomUser, showReactions: boolean) {
    const seats = [...this.seats.values()].filter((seat) => seat.user.id === user.id);
    for (const seat of seats) Object.assign(seat, { user, showReactions });
    const guest = this.guests.get(user.id);
    if (guest && guest.name !== user.name) {
      this.guests.set(user.id, { ...guest, name: user.name });
      this.tellGuests();
    }
    if (seats.length) this.broadcastMembers();
  }

  /** Das Konto ist gelöscht oder gesperrt: Nachrichten weg, Verbindungen zu. */
  remove(userId: string) {
    this.setMod(userId, false);
    this.dropGuest(userId);
    this.clearMessages(userId);
    for (const seat of [...this.seats.values()]) {
      if (seat.user.id !== userId) continue;
      seat.send({ type: "denied", reason: "Dieses Konto ist nicht mehr aktiv." });
      this.leave(seat.id);
      seat.close();
    }
  }

  /** Der nächste Film im Dauerkino. Gespeichert ist er schon. */
  show({ title, filmTitle = this.seed.filmTitle, url, playback }: NextFilm) {
    this.seed = { ...this.seed, title, filmTitle };
    this.url = url;
    this.playback = playback;
    this.broadcast({ type: "content", url, filmTitle, title });
    this.broadcast({ type: "playback", playback, origin: null });
  }

  private setPlayback(playback: Playback, origin: string | null) {
    this.playback = playback;
    this.broadcast({ type: "playback", playback, origin });
    return this.store.savePlayback(this.seed.sessionId, playback);
  }

  /** Demo-Hosts haben keine Webcam. Statt einer Übertragung läuft bei allen eine Aufnahme. */
  playClip(conn: string, clip: string, video: boolean) {
    if (this.seats.get(conn)?.user.id === this.seed.hostId) this.setLive({ conn, audio: true, video, clip });
  }

  private setLive(live: Live) {
    this.live = live;
    this.broadcast({ type: "live", live });
  }

  private inTeam(userId: string) {
    return this.rank(userId) > 0;
  }

  private dueIn(message: ChatMessage) {
    return message.at + this.modes.delay * 1000 - this.now();
  }

  private sees(userId: string, message: ChatMessage) {
    return !this.waiting.has(message.id) || userId === message.userId || this.inTeam(userId);
  }

  private marked(message: ChatMessage): ChatMessage {
    return this.waiting.has(message.id) ? { ...message, pending: true } : message;
  }

  /** Zeigt allen, was lange genug gewartet hat, und stellt den Wecker für die nächste Nachricht. */
  private release() {
    clearTimeout(this.timer);
    for (const message of this.messages) {
      if (!this.waiting.has(message.id)) continue;
      const wait = this.dueIn(message);
      if (wait > 0) {
        this.timer = setTimeout(() => this.release(), wait);
        return;
      }
      this.waiting.delete(message.id);
      this.broadcast({ type: "chat", message });
    }
  }

  /** Das Team von TeleJam steht über dem Host, der Host über seinen Mods. */
  private rank(userId: string) {
    return roomRank(this.staff[userId], userId === this.seed.hostId, this.mods.has(userId));
  }

  /** Eingreifen darf man nur bei Leuten, die weniger dürfen als man selbst. */
  private outranks(byId: string, userId: string) {
    return byId !== userId && this.rank(byId) > this.rank(userId);
  }

  setStaff(staff: Record<string, StaffRole>) {
    this.staff = staff;
    // Wer ins Team kommt, ist in keinem Kanal mehr gesperrt.
    for (const userId of Object.keys(staff)) if (this.bans.delete(userId)) this.tellBan(userId);
    this.broadcast({ type: "staff", staff });
  }

  notice(text: string) {
    this.broadcast({ type: "notice", text });
  }

  private banOf(userId: string): Ban | null {
    const ban = this.bans.get(userId);
    if (!ban) return null;
    if (ban.until === null || ban.until > this.now()) return ban;
    this.bans.delete(userId);
    return null;
  }

  private tellBan(userId: string) {
    const ban = this.banOf(userId);
    this.tell(userId, { type: "ban", ban });
    this.observer()?.changed();
  }

  private tellTeam(text: string) {
    for (const seat of this.seats.values())
      if (this.inTeam(seat.user.id)) seat.send({ type: "notice", text });
  }

  private setMod(userId: string, mod: boolean) {
    if (mod === this.mods.has(userId)) return;
    if (mod) this.mods.add(userId);
    else this.mods.delete(userId);
    this.broadcast({ type: "mods", mods: [...this.mods] });
    if (!mod) return;
    // Neue Mods sehen ab sofort auch, was noch wartet.
    for (const seat of this.seats.values())
      if (seat.user.id === userId)
        for (const m of this.messages) if (this.waiting.has(m.id)) seat.send({ type: "chat", message: this.marked(m) });
  }

  private speaking() {
    return [...this.guests.values()].filter((g) => !g.asked).map((g) => g.id);
  }

  /** Wer nur angefragt ist, geht die anderen nichts an. */
  private guestsFor(userId: string) {
    return [...this.guests.values()].filter((g) => !g.asked || userId === g.id || userId === this.seed.hostId);
  }

  private tellGuests() {
    for (const seat of this.seats.values()) seat.send({ type: "guests", guests: this.guestsFor(seat.user.id) });
  }

  private saveGuests() {
    this.tellGuests();
    this.observer()?.changed();
    return this.store.saveGuests(this.seed.sessionId, this.speaking());
  }

  private dropGuest(userId: string) {
    const guest = this.guests.get(userId);
    if (!guest) return;
    this.guests.delete(userId);
    if (guest.asked) return this.tellGuests();
    this.saveGuests().catch((error) => console.error("Gäste nicht gespeichert:", error));
  }

  private dropMessage(id: string) {
    const rest = this.messages.filter((m) => m.id !== id);
    if (rest.length === this.messages.length) return;
    this.messages = rest;
    this.waiting.delete(id);
    this.broadcast({ type: "chat.deleted", id });
  }

  clearMessages(userId: string | null) {
    this.messages = userId ? this.messages.filter((m) => m.userId !== userId) : [];
    this.waiting = new Set(this.messages.filter((m) => this.waiting.has(m.id)).map((m) => m.id));
    this.broadcast({ type: "chat.cleared", userId });
  }

  private nameOf(userId: string) {
    const seat = [...this.seats.values()].find((s) => s.user.id === userId);
    return seat?.user.name ?? this.messages.find((m) => m.userId === userId)?.name ?? "jemanden";
  }

  private async sendCard(seat: Seat, userId: string) {
    const card = await this.store.card(this.seed.hostId, this.seed.sessionId, userId, this.outranks(seat.user.id, userId));
    if (card) seat.send({ type: "user.card", card });
  }

  /** Höchstens so viele Aktionen in 5 Sekunden. */
  private allow(times: number[], max: number) {
    const since = this.now() - 5000;
    while (times.length && times[0]! <= since) times.shift();
    if (times.length >= max) return false;
    times.push(this.now());
    return true;
  }

  private hasFilmTab(userId: string) {
    return [...this.seats.values()].some((s) => s.user.id === userId && s.filmTab);
  }

  private tellFilmTab(userId: string) {
    const open = this.hasFilmTab(userId);
    this.tell(userId, { type: "filmTab", open });
  }

  /** Jeder bekommt höchstens so viele Leute geschickt. Mit allen wüchse die Datenmenge im Quadrat der Zuschauer. */
  private crowd(): { members: Member[]; count: Headcount } {
    const all = this.members();
    const rank = (m: Member) => (m.isHost ? 0 : this.guests.has(m.id) ? 1 : this.staff[m.id] || this.mods.has(m.id) ? 2 : 3);
    const members = all.length > CROWD ? [...all].sort((a, b) => rank(a) - rank(b)).slice(0, CROWD) : all;
    return { members, count: { all: all.length, plugin: all.filter((m) => m.plugin).length } };
  }

  private members(): Member[] {
    const byUser = new Map<string, Member>();
    for (const seat of this.seats.values()) {
      const member = byUser.get(seat.user.id) ?? {
        ...seat.user,
        isHost: seat.user.id === this.seed.hostId,
        plugin: false,
      };
      if (seat.client === "ext") member.plugin = true;
      byUser.set(seat.user.id, member);
    }
    return [...byUser.values()].sort((a, b) => Number(b.isHost) - Number(a.isHost) || a.name.localeCompare(b.name));
  }

  private broadcastMembers() {
    this.observer()?.changed();
    // Strömen zum Start viele auf einmal herein, reicht eine Liste je Sekunde.
    if (this.seats.size > CROWD) this.crowdTimer ??= setTimeout(() => this.sendCrowd(), 1000);
    else this.sendCrowd();
  }

  private sendCrowd() {
    clearTimeout(this.crowdTimer);
    this.crowdTimer = undefined;
    this.broadcast({ type: "members", ...this.crowd() });
  }

  private broadcast(message: ServerMessage) {
    for (const seat of this.seats.values()) seat.send(message);
  }

  private sendTo(conn: string, message: ServerMessage) {
    this.seats.get(conn)?.send(message);
  }
}

export class RoomHub {
  private rooms = new Map<string, Promise<Room | null>>();
  observer: RoomObserver | null = null;

  constructor(
    private store: RoomStore,
    private now: () => number = Date.now,
  ) {}

  open(sessionId: string): Promise<Room | null> {
    let room = this.rooms.get(sessionId);
    if (!room) {
      room = this.store
        .load(sessionId)
        .then((seed) =>
          seed
            ? new Room(seed, this.store, () => this.rooms.delete(sessionId), (e) => this.moderate(e), this.now, () => this.observer)
            : null,
        );
      this.rooms.set(sessionId, room);
      room.then(
        (r) => r ?? this.rooms.delete(sessionId),
        () => this.rooms.delete(sessionId),
      );
    }
    return room;
  }

  /** Auch für Eingriffe außerhalb des Chats, etwa von der Seite „Moderation“. */
  async moderate(entry: ModEntry) {
    await this.store.moderate(entry);
    for (const open of [...this.rooms.values()]) {
      const room = await open.catch(() => null);
      if (room?.hostId === entry.hostId) room.apply(entry);
    }
  }

  async clearMessages(sessionId: string, userId: string) {
    (await this.rooms.get(sessionId))?.clearMessages(userId);
  }

  /** Die Einstellung gilt sofort, auch mitten im Film. */
  /** Das Profil hat sich geändert: Offene Räume zeigen es sofort. */
  async updateUser(user: RoomUser, showReactions: boolean) {
    for (const open of [...this.rooms.values()]) (await open.catch(() => null))?.updateUser(user, showReactions);
  }

  /** Alle offenen Räume mit den Leuten darin. Das Dauerkino fehlt, dort gibt es auf Discord nichts zu hören. */
  async seating(): Promise<Seating[]> {
    const open = await Promise.all([...this.rooms.values()].map((room) => room.catch(() => null)));
    return open.flatMap((room) => (room?.size && !room.auto ? [room.seating()] : []));
  }

  async tell(sessionId: string, userId: string, message: ServerMessage) {
    (await this.rooms.get(sessionId))?.tell(userId, message);
  }

  /** Nimmt eine Person aus allen offenen Räumen. Ihre eigenen Sessions enden. */
  async remove(userId: string) {
    this.observer?.removed(userId);
    for (const open of [...this.rooms.values()]) {
      const room = await open.catch(() => null);
      if (room?.hostId === userId) await room.end();
      else room?.remove(userId);
    }
  }

  /** Jemand kommt ins Team von TeleJam oder verlässt es. */
  async setStaff(staff: Record<string, StaffRole>) {
    for (const open of [...this.rooms.values()]) (await open.catch(() => null))?.setStaff(staff);
  }

  async tellAll(sessionId: string, text: string) {
    (await this.rooms.get(sessionId))?.notice(text);
  }

  async show(sessionId: string, film: NextFilm) {
    (await this.rooms.get(sessionId))?.show(film);
  }

  async viewers(sessionId: string): Promise<number> {
    return (await this.rooms.get(sessionId))?.size ?? 0;
  }

  async hostHere(sessionId: string) {
    const room = await this.rooms.get(sessionId);
    return Boolean(room?.has((id) => id === room.hostId));
  }

  async end(sessionId: string) {
    const room = await this.rooms.get(sessionId);
    if (room) await room.end();
    else await this.store.end(sessionId);
  }
}
