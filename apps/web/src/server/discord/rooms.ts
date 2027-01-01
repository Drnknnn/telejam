import type { DiscordState, ServerMessage } from "@flickmates/shared";
import type { RoomObserver, Seating } from "../rooms";

/** So lange behält man seinen Platz, wenn die Verbindung weg ist, zum Beispiel beim Neuladen der Seite. */
const GRACE = 20_000;
/** Lässt sich ein Raum nicht anlegen, wartet der nächste Versuch so lange. */
const RETRY = 60_000;
/** So lange hat Discord Zeit, ein neues Rederecht im Raum wirksam zu machen. */
const SETTLE = 1500;

/** Was wir von Discord brauchen. In Tests durch einen Nachbau ersetzt. */
export interface DiscordServer {
  foyer: string;
  url: string;
  /** Sprachkanal, in dem jemand gerade ist */
  voiceOf(discordId: string): string | null;
  occupants(channelId: string): string[];
  /** null trennt die Person vom Sprachkanal. */
  move(discordId: string, channelId: string | null): Promise<unknown>;
  openRoom(sessionId: string, name: string, speakers: string[]): Promise<string>;
  /** Genau diese Personen dürfen danach sprechen. */
  setSpeakers(channelId: string, speakers: string[]): Promise<unknown>;
  /** Ist die Person gerade stumm geschaltet, weil ihr im Kanal das Rederecht fehlt? */
  isSilenced(discordId: string): boolean;
  closeRoom(channelId: string): Promise<unknown>;
}

interface Hub {
  seating(): Promise<Seating[]>;
  tell(sessionId: string, userId: string, message: ServerMessage): Promise<void>;
}

type Place = Pick<Seating, "sessionId" | "hostId" | "guests">;

interface VoiceRoom {
  channel: string;
  /** Der Host. null = aus der Zeit vor einem Neustart übernommen */
  speaker: string | null;
  /** Wer sprechen darf, also Host und Gäste. null = noch nicht abgeglichen */
  speakers: string[] | null;
  /** Nach einem Neustart bleibt der Raum so lange stehen, bis sich alle neu verbunden haben. */
  keepUntil?: number;
}

/**
 * Hält die Räume auf Discord im Gleichschritt mit den Jams: Wer verbunden ist und in einem Sprachkanal wartet,
 * kommt in den Raum zu seinem Jam und danach wieder zurück. Den Raum gibt es erst, wenn der Host da ist.
 * Aus anderen Sprachkanälen holt der Bot jeden nur einmal je Jam, sonst käme man nie mehr weg.
 */
export class DiscordRooms implements RoomObserver {
  /** TeleJam-Konto → Discord-Konto */
  private links = new Map<string, string>();
  private rooms = new Map<string, VoiceRoom>();
  /** Jam, in dem jemand zuletzt war, und bis wann der Platz ohne Verbindung noch gilt */
  private last = new Map<string, { sessionId: string; until: number }>();
  /** Jam, in dessen Raum jemand schon war */
  private fetched = new Map<string, string>();
  private retryAt = new Map<string, number>();
  private moving = new Set<string>();
  private told = new Map<string, string>();
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private hub: Hub,
    private server: DiscordServer,
    private now: () => number = Date.now,
    private settle = SETTLE,
  ) {}

  /** Räume, die vor einem Neustart schon offen waren */
  adopt(rooms: { sessionId: string; channel: string }[]) {
    for (const { sessionId, channel } of rooms) this.rooms.set(sessionId, { channel, speaker: null, speakers: null, keepUntil: this.now() + GRACE });
  }

  setLinks(links: Map<string, string>) {
    this.links = new Map(links);
  }

  changed() {
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      this.sync().catch((error: Error) => console.warn(`Discord: Abgleich fehlgeschlagen: ${error.message}`));
    }, 150);
  }

  ended(sessionId: string) {
    for (const [userId, seat] of this.last) if (seat.sessionId === sessionId) this.last.delete(userId);
    this.changed();
  }

  /** Konto getrennt, gesperrt oder gelöscht: raus aus unseren Kanälen. */
  removed(userId: string) {
    const discordId = this.links.get(userId);
    this.links.delete(userId);
    this.last.delete(userId);
    if (discordId && this.isOurs(this.server.voiceOf(discordId))) void this.move(discordId, null);
    this.changed();
  }

  discordFor(userId: string, room: Place) {
    const state = this.stateOf(userId, room);
    this.told.set(`${room.sessionId} ${userId}`, JSON.stringify(state));
    return state;
  }

  /** Gleicht alles einmal ab. Kommt währenddessen etwas Neues, folgt direkt ein weiterer Durchgang. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.pass();
      } while (this.again);
    })().finally(() => (this.running = null));
    return this.running;
  }

  private stateOf(userId: string, { sessionId, hostId, guests }: Place): DiscordState {
    const host = this.links.get(hostId);
    const mine = this.links.get(userId);
    const voice = mine ? this.server.voiceOf(mine) : null;
    const channel = this.rooms.get(sessionId)?.channel;
    const isHere = (discordId?: string) => Boolean(discordId && channel && this.server.voiceOf(discordId) === channel);
    return {
      linked: Boolean(mine),
      hostLinked: Boolean(host),
      where: voice && voice === channel ? "room" : this.isWaiting(userId, sessionId) ? "waiting" : "away",
      hostHere: isHere(host),
      guestsHere: guests.filter((id) => isHere(this.links.get(id))),
      url: this.server.url,
    };
  }

  private isOurs(channel: string | null) {
    return channel !== null && (channel === this.server.foyer || [...this.rooms.values()].some((r) => r.channel === channel));
  }

  /** Sitzt in einem Sprachkanal, aus dem wir zu diesem Jam holen dürfen */
  private isWaiting(userId: string, sessionId: string) {
    const voice = this.server.voiceOf(this.links.get(userId) ?? "");
    return voice !== null && (this.isOurs(voice) || this.fetched.get(userId) !== sessionId);
  }

  private isKept({ keepUntil = 0 }: VoiceRoom) {
    return keepUntil > this.now();
  }

  private async pass() {
    const open = await this.hub.seating();
    const places = this.places(open);
    const used = new Set(places.values());

    for (const [sessionId, room] of this.rooms) {
      const jam = open.find((o) => o.sessionId === sessionId);
      // Nach einem Neustart wissen wir erst mit offener Lobby wieder, wem der Raum gehört.
      if (jam) room.speaker ??= this.links.get(jam.hostId) ?? null;
      const sameHost = !jam || (room.speaker !== null && this.links.get(jam.hostId) === room.speaker);
      if ((!used.has(sessionId) && !this.isKept(room)) || !sameHost) await this.close(sessionId, room.channel);
    }
    for (const jam of open) {
      const { sessionId, title, hostId } = jam;
      const speaker = this.links.get(hostId);
      const hostReady = places.get(hostId) === sessionId && this.isWaiting(hostId, sessionId);
      if (!speaker || !hostReady || this.rooms.has(sessionId) || (this.retryAt.get(sessionId) ?? 0) > this.now()) continue;
      try {
        const speakers = this.speakersOf(jam);
        this.rooms.set(sessionId, { channel: await this.server.openRoom(sessionId, title, speakers), speaker, speakers });
        this.retryAt.delete(sessionId);
      } catch (error) {
        this.retryAt.set(sessionId, this.now() + RETRY);
        console.warn(`Discord: Raum nicht angelegt: ${(error as Error).message}`);
      }
    }

    for (const jam of open) await this.updateSpeakers(jam);

    for (const [userId, discordId] of this.links) {
      const voice = this.server.voiceOf(discordId);
      const place = places.get(userId);
      const room = this.rooms.get(place ?? "");
      if (!place) this.fetched.delete(userId);
      if (voice === null) continue;
      if (room && voice === room.channel) this.fetched.set(userId, place!);
      else if (room && this.isWaiting(userId, place!)) void this.move(discordId, room.channel);
      else if (!this.isOurs(voice) || voice === this.server.foyer) continue;
      else if (place || ![...this.rooms.values()].some((r) => r.channel === voice && this.isKept(r))) void this.move(discordId, this.server.foyer);
    }

    const before = this.told;
    this.told = new Map();
    for (const room of open)
      for (const userId of room.users.keys()) {
        const discord = this.stateOf(userId, room);
        const [key, text] = [`${room.sessionId} ${userId}`, JSON.stringify(discord)];
        this.told.set(key, text);
        if (before.get(key) !== text) void this.hub.tell(room.sessionId, userId, { type: "discord", discord });
      }
  }

  private speakersOf({ hostId, guests, banned }: Seating) {
    return [hostId, ...guests.filter((id) => !banned.has(id))].flatMap((id) => this.links.get(id) ?? []);
  }

  /** Gibt Gästen das Rederecht und nimmt es ihnen wieder. */
  private async updateSpeakers(jam: Seating) {
    const room = this.rooms.get(jam.sessionId);
    const speakers = this.speakersOf(jam);
    const before = room?.speakers;
    if (!room || before?.join() === speakers.join() || (this.retryAt.get(jam.sessionId) ?? 0) > this.now()) return;
    try {
      await this.server.setSpeakers(room.channel, speakers);
      room.speakers = speakers;
      this.retryAt.delete(jam.sessionId);
    } catch (error) {
      this.retryAt.set(jam.sessionId, this.now() + RETRY);
      return console.warn(`Discord: Rederecht nicht geändert: ${(error as Error).message}`);
    }
    const changed = before ? [...before, ...speakers].filter((id) => before.includes(id) !== speakers.includes(id)) : this.server.occupants(room.channel);
    setTimeout(() => void this.applySpeaking(room, changed), this.settle);
  }

  /** Greift das Recht im laufenden Gespräch nicht, hilft einmal kurz raus. Der nächste Abgleich holt die Person zurück. */
  private async applySpeaking(room: VoiceRoom, changed: string[]) {
    for (const id of changed)
      if (this.server.voiceOf(id) === room.channel && this.server.isSilenced(id) === room.speakers?.includes(id)) await this.move(id, this.server.foyer);
    this.changed();
  }

  /** Zu welchem Jam jede verbundene Person gehört. Wer in mehreren sitzt, gehört zum zuletzt betretenen. */
  private places(open: Seating[]) {
    const newest = new Map<string, { sessionId: string; since: number }>();
    for (const { sessionId, users, banned } of open)
      for (const [userId, since] of users) {
        if (!this.links.has(userId)) continue;
        if (banned.has(userId)) {
          if (this.last.get(userId)?.sessionId === sessionId) this.last.delete(userId);
        } else if (since >= (newest.get(userId)?.since ?? 0)) newest.set(userId, { sessionId, since });
      }
    for (const [userId, { sessionId }] of newest) this.last.set(userId, { sessionId, until: this.now() + GRACE });
    for (const [userId, { until }] of this.last) if (until <= this.now()) this.last.delete(userId);
    return new Map([...this.last].map(([userId, { sessionId }]) => [userId, sessionId]));
  }

  private async close(sessionId: string, channel: string) {
    this.rooms.delete(sessionId);
    await Promise.all(this.server.occupants(channel).map((id) => this.move(id, this.server.foyer)));
    await this.server.closeRoom(channel);
  }

  private async move(discordId: string, channel: string | null) {
    if (this.moving.has(discordId)) return;
    this.moving.add(discordId);
    try {
      await this.server.move(discordId, channel);
    } catch {
      // Hat in der Zwischenzeit aufgelegt. Steht danach etwas falsch, räumt der nächste Abgleich auf.
    } finally {
      this.moving.delete(discordId);
    }
  }
}
