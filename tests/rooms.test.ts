import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientMessage } from "../packages/shared/src/schema";
import { EMPTY_ROOM, reduceRoom, type ClientMessage, type ServerMessage } from "../packages/shared/src";
import { CROWD, RoomHub, type ModEntry, type RoomSeed, type RoomStore } from "../apps/web/src/server/rooms";

let time = 0;
let saved: { ended: boolean; content: string | null; messages: string[]; log: ModEntry[]; guests: string[] };
let hub: RoomHub;
let stored: RoomSeed;
let counter = 0;

const seed: RoomSeed = {
  sessionId: "s1",
  title: "Abend",
  filmTitle: "Film",
  provider: "netflix",
  url: "https://www.netflix.com/watch/81458416",
  hostId: "host",
  mods: ["mod", "mod2"],
  guests: [],
  bans: [],
  modes: { slow: 0, followersOnly: false, delay: 0 },
  playback: null,
  messages: [],
  ice: [],
};

beforeEach(() => {
  time = 1_000_000;
  stored = seed;
  saved = { ended: false, content: null, messages: [], log: [], guests: [] };
  const store: RoomStore = {
    load: async (id) => (id === "s1" ? stored : id === "s2" ? { ...seed, sessionId: "s2" } : null),
    addMessage: async (_, m) => void saved.messages.push(m.text),
    deleteMessage: async () => {},
    moderate: async (entry) => void saved.log.push(entry),
    card: async (_host, _session, id, withHistory) => ({
      id,
      name: id,
      username: id,
      color: "#fff",
      image: null,
      createdAt: 0,
      follows: false,
      followsSince: null,
      history: withHistory ? { ban: null, messages: 0, bans: 0, recent: [] } : null,
    }),
    isFollower: async (_, userId) => userId === "fan",
    savePlayback: async () => {},
    saveContent: async (_, url) => void (saved.content = url),
    saveGuests: async (_, ids) => void (saved.guests = ids),
    end: async () => void (saved.ended = true),
  };
  hub = new RoomHub(store, () => time);
});

async function join(userId: string, client: "web" | "ext" = "ext", session = "s1") {
  const room = (await hub.open(session))!;
  const inbox: ServerMessage[] = [];
  const conn = `c${++counter}`;
  let closed = false;
  room.join({
    id: conn,
    client,
    user: { id: userId, name: userId, username: userId, color: "#fff", image: null },
    send: (m) => inbox.push(m),
    close: () => (closed = true),
  });
  return {
    conn,
    say: (m: ClientMessage) => room.handle(conn, m),
    leave: () => room.leave(conn),
    inbox,
    last: <T extends ServerMessage["type"]>(type: T) =>
      inbox.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type).at(-1),
    count: (type: ServerMessage["type"]) => inbox.filter((m) => m.type === type).length,
    isClosed: () => closed,
  };
}

it("schickt in großen Runden nur einen Ausschnitt der Zuschauer und bündelt die Listen", async () => {
  vi.useFakeTimers();
  const first = await join("a-first", "web");
  for (let i = 0; i < CROWD + 40; i++) await join(`gast${i}`, i % 2 ? "web" : "ext");
  await join("host", "web");
  const before = first.count("members");
  await join("zuletzt", "web");
  await join("mod", "web");
  expect(first.count("members")).toBe(before);
  vi.advanceTimersByTime(1000);
  expect(first.count("members")).toBe(before + 1);
  const { members, count } = first.last("members")!;
  expect(members).toHaveLength(CROWD);
  expect(members.slice(0, 2).map((m) => m.id)).toEqual(["host", "mod"]);
  expect(count).toEqual({ all: CROWD + 44, plugin: (CROWD + 40) / 2 });
  vi.useRealTimers();
});

describe("Raum", () => {
  it("lässt eine Aufnahme nur für den Host laufen und nie auf Wunsch eines Browsers", async () => {
    const host = await join("host", "web");
    const guest = await join("guest");
    const room = (await hub.open("s1"))!;
    room.playClip(guest.conn, "/falsch.mp4", true);
    expect(guest.count("live")).toBe(0);
    room.playClip(host.conn, "/demo.mp4", false);
    expect(guest.last("live")?.live).toEqual({ conn: host.conn, audio: true, video: false, clip: "/demo.mp4" });
    await host.say({ type: "host.live", audio: true, video: true, clip: "/fremd.mp4" } as ClientMessage);
    expect(guest.last("live")?.live.clip).toBeUndefined();
    host.leave();
    expect(guest.last("live")?.live).toEqual({ conn: null, audio: false, video: false });
  });

  it("schickt Reaktionen nur an alle, die sie sehen wollen, auch nach einem Wechsel mitten im Film", async () => {
    const [guest, quiet, tab] = [await join("fan"), await join("still"), await join("still", "web")];
    const still = { id: "still", name: "still", username: "still", color: "#fff", image: null };
    await hub.updateUser(still, false);
    await quiet.say({ type: "reaction", emoji: "🔥" });
    expect([guest, quiet, tab].map((p) => p.count("reaction"))).toEqual([1, 0, 0]);
    await hub.updateUser(still, true);
    await guest.say({ type: "reaction", emoji: "🍿" });
    expect([guest, quiet, tab].map((p) => p.count("reaction"))).toEqual([2, 1, 1]);
  });

  it("zeigt ein neues Profilbild sofort allen im Raum", async () => {
    const [guest] = [await join("fan"), await join("neu")];
    await hub.updateUser({ id: "neu", name: "Neuer Name", username: "neu", color: "#fff", image: "/avatar/1" }, true);
    expect(guest.last("members")?.members.find((m) => m.id === "neu")).toMatchObject({ name: "Neuer Name", image: "/avatar/1" });
  });

  it("startet für alle mit demselben Countdown", async () => {
    const host = await join("host", "web");
    const guest = await join("guest");
    await host.say({ type: "host.start", delay: 10 });
    expect(guest.last("playback")?.playback).toEqual({ started: true, playing: true, position: 0, at: time + 10_000 });
  });

  it("gibt Pause und Spulen des Hosts weiter, ignoriert aber Gäste", async () => {
    const host = await join("host");
    const guest = await join("guest");
    await host.say({ type: "host.start", delay: 3 });
    time += 10_000;
    await guest.say({ type: "host.playback", playing: false, position: 1, at: time });
    expect(host.last("playback")?.playback.playing).toBe(true);
    await host.say({ type: "host.playback", playing: false, position: 7, at: time });
    expect(guest.last("playback")?.playback).toEqual({ started: true, playing: false, position: 7, at: time });
  });

  it("nimmt während des Countdowns keine Player-Meldungen an", async () => {
    const host = await join("host");
    await host.say({ type: "host.start", delay: 10 });
    await host.say({ type: "host.playback", playing: false, position: 0, at: time });
    expect(host.last("playback")?.playback.playing).toBe(true);
  });

  it("verschickt regelmäßige Meldungen nur bei echter Abweichung", async () => {
    const host = await join("host");
    const guest = await join("guest");
    await host.say({ type: "host.start", delay: 3 });
    time += 13_000;
    const before = guest.count("playback");
    await host.say({ type: "host.playback", playing: true, position: 10.09, at: time, beat: true });
    expect(guest.count("playback")).toBe(before);
    await host.say({ type: "host.playback", playing: true, position: 9.8, at: time, beat: true });
    expect(guest.count("playback")).toBe(before + 1);
  });

  it("zählt Webseite und Plugin einer Person als ein Mitglied", async () => {
    const web = await join("guest", "web");
    const ext = await join("guest", "ext");
    expect(web.last("members")?.members).toMatchObject([{ id: "guest", plugin: true }]);
    ext.leave();
    expect(web.last("members")?.members).toMatchObject([{ plugin: false }]);
  });

  it("meldet den Film-Tab nur der eigenen Lobby-Seite und schickt dafür keine Zuschauerliste", async () => {
    const [web, ext, other] = [await join("guest", "web"), await join("guest", "ext"), await join("fan", "web")];
    const lists = other.count("members");
    for (const state of ["loading", "ready", "synced", "detached", "synced"] as const) await ext.say({ type: "player", state });
    expect([web.count("filmTab"), web.last("filmTab")?.open]).toEqual([1, true]);
    expect((await join("guest", "web")).last("welcome")?.room.filmTab).toBe(true);
    expect(other.last("welcome")?.room.filmTab).toBe(false);
    expect([other.count("filmTab"), other.count("members") - lists]).toEqual([0, 1]);
    ext.leave();
    expect(web.last("filmTab")?.open).toBe(false);
  });

  it("bremst Spam und gibt abgelehnte Nachrichten zurück", async () => {
    const guest = await join("guest", "web");
    for (let i = 0; i < 10; i++) await guest.say({ type: "chat", text: `n${i}` });
    expect(saved.messages).toHaveLength(6);
    expect(guest.last("notice")).toMatchObject({ draft: "n9" });
  });

  it("lässt nur Host oder Verfasser löschen", async () => {
    const host = await join("host", "web");
    const guest = await join("guest", "web");
    await host.say({ type: "chat", text: "von mir" });
    const id = guest.last("chat")!.message.id;
    await guest.say({ type: "chat.delete", id });
    expect(host.count("chat.deleted")).toBe(0);
    await host.say({ type: "chat.delete", id });
    expect(guest.last("chat.deleted")?.id).toBe(id);
  });

  it("übernimmt nur Links des richtigen Dienstes", async () => {
    const host = await join("host");
    await host.say({ type: "host.content", url: "https://evil.example/watch/81458416" });
    await host.say({ type: "host.content", url: "https://www.amazon.de/gp/video/detail/B00TEST123" });
    expect(saved.content).toBeNull();
    await host.say({ type: "host.content", url: "https://www.netflix.com/watch/70131314" });
    expect(saved.content).toBe("https://www.netflix.com/watch/70131314");
  });

  it("leitet Mediensignale nur zwischen Host und Zuschauer", async () => {
    const host = await join("host", "web");
    const a = await join("a");
    const b = await join("b");
    await host.say({ type: "host.live", audio: true, video: false });
    await a.say({ type: "rtc.want" });
    expect(host.last("rtc.want")?.from).toBe(a.conn);
    await a.say({ type: "rtc.signal", to: b.conn, data: 1 });
    expect(b.count("rtc.signal")).toBe(0);
    await host.say({ type: "rtc.signal", to: a.conn, data: 2 });
    expect(a.last("rtc.signal")?.data).toBe(2);
    host.leave();
    expect(a.last("live")?.live.conn).toBeNull();
  });

  it("beendet die Session für alle", async () => {
    const host = await join("host", "web");
    const guest = await join("guest");
    await guest.say({ type: "host.end" });
    expect(saved.ended).toBe(false);
    await host.say({ type: "host.end" });
    expect(saved.ended).toBe(true);
    expect(guest.count("ended")).toBe(1);
    expect(guest.isClosed()).toBe(true);
  });
});

describe("Moderation", () => {
  const ban = (userId: string, minutes: number | null = 10) => ({ type: "mod.ban", userId, minutes }) as const;

  it("sperrt auf Zeit, räumt die Nachrichten weg und gibt danach wieder frei", async () => {
    const mod = await join("mod", "web");
    const guest = await join("guest", "web");
    await guest.say({ type: "chat", text: "blöd" });
    await mod.say(ban("guest"));
    expect(mod.last("chat.cleared")).toMatchObject({ userId: "guest" });
    expect(guest.last("ban")?.ban).toEqual({ until: time + 600_000, reason: null });
    await guest.say({ type: "chat", text: "noch da" });
    await guest.say({ type: "reaction", emoji: "🔥" });
    expect(saved.messages).toEqual(["blöd"]);
    expect(mod.count("reaction")).toBe(0);
    time += 600_001;
    await guest.say({ type: "chat", text: "wieder da" });
    expect(saved.messages).toEqual(["blöd", "wieder da"]);
  });

  it("gilt in allen offenen Räumen des Hosts und beim erneuten Betreten", async () => {
    const mod = await join("mod", "web");
    const other = await join("guest", "web", "s2");
    await mod.say(ban("guest", null));
    expect(other.last("ban")?.ban).toEqual({ until: null, reason: null });
    const again = await join("guest", "ext", "s2");
    expect(again.last("welcome")?.room.ban).toEqual({ until: null, reason: null });
    await mod.say({ type: "mod.unban", userId: "guest" });
    expect(other.last("ban")?.ban).toBeNull();
  });

  it("lässt Mods weder an den Host noch an andere Mods", async () => {
    const host = await join("host", "web");
    const mod = await join("mod", "web");
    const mod2 = await join("mod2", "web");
    const guest = await join("guest", "web");
    await host.say({ type: "chat", text: "vom Host" });
    await mod2.say({ type: "chat", text: "vom Mod" });
    for (const id of ["host", "mod2", "mod"]) await mod.say(ban(id));
    for (const { id } of mod.last("welcome")!.room.messages) await mod.say({ type: "chat.delete", id });
    await mod.say({ type: "chat.delete", id: mod.last("chat")!.message.id });
    await mod.say({ type: "host.mod", userId: "guest", mod: true });
    for (const message of [ban("mod"), { type: "mod.clear" }, { type: "mod.modes", slow: 30, followersOnly: true, delay: 0 }, { type: "mod.unban", userId: "x" }] as const)
      await guest.say(message);
    expect(saved.log).toEqual([]);
  });

  it("lässt Mods Nachrichten von Zuschauern löschen", async () => {
    const mod = await join("mod", "web");
    const guest = await join("guest", "web");
    await guest.say({ type: "chat", text: "weg damit" });
    await mod.say({ type: "chat.delete", id: mod.last("chat")!.message.id });
    expect(guest.count("chat.deleted")).toBe(1);
    expect(saved.log).toMatchObject([{ action: "delete", byId: "mod", userId: "guest" }]);
  });

  it("lässt nur den Host Mods ernennen, gesperrte verlieren das Recht", async () => {
    const host = await join("host", "web");
    const guest = await join("guest", "web");
    await host.say({ type: "host.mod", userId: "guest", mod: true });
    expect(guest.last("mods")?.mods).toContain("guest");
    await host.say(ban("guest"));
    expect(host.last("mods")?.mods).not.toContain("guest");
  });

  it("zeigt den Verlauf nur, wer eingreifen darf", async () => {
    const mod = await join("mod", "web");
    const guest = await join("guest", "web");
    await guest.say({ type: "user.card", userId: "mod" });
    expect(guest.last("user.card")?.card.history).toBeNull();
    await mod.say({ type: "user.card", userId: "guest" });
    expect(mod.last("user.card")?.card.history).not.toBeNull();
    await mod.say({ type: "user.card", userId: "host" });
    expect(mod.last("user.card")?.card.history).toBeNull();
  });

  it("bremst im langsamen Modus und lässt sonst nur Follower schreiben, Mods immer", async () => {
    const mod = await join("mod", "web");
    const guest = await join("guest", "web");
    const fan = await join("fan", "web");
    await mod.say({ type: "mod.modes", slow: 30, followersOnly: true, delay: 0 });
    await guest.say({ type: "chat", text: "a" });
    await fan.say({ type: "chat", text: "b" });
    await fan.say({ type: "chat", text: "c" });
    await mod.say({ type: "chat", text: "d" });
    await mod.say({ type: "chat", text: "e" });
    time += 30_000;
    await fan.say({ type: "chat", text: "f" });
    expect(saved.messages).toEqual(["b", "d", "e", "f"]);
  });
});

describe("Anti-Spoiler", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const wait = (seconds: number) => {
    time += seconds * 1000;
    vi.advanceTimersByTime(seconds * 1000);
  };
  const delay = (seconds: number) => ({ type: "mod.modes", slow: 0, followersOnly: false, delay: seconds }) as const;
  /** Was die Person am Ende im Chat sieht, wartende Nachrichten mit Stern */
  const chat = ({ inbox }: { inbox: ServerMessage[] }) =>
    inbox.reduce(reduceRoom, EMPTY_ROOM).room!.messages.map((m) => m.text + (m.pending ? "*" : ""));

  it("zeigt Nachrichten sofort nur Host, Mods und Verfasser, allen anderen später", async () => {
    const [host, mod, guest, fan] = [await join("host", "web"), await join("mod"), await join("guest"), await join("fan")];
    await mod.say(delay(30));
    await guest.say({ type: "chat", text: "er stirbt" });
    await mod.say({ type: "chat", text: "vom Mod" });
    await host.say({ type: "chat", text: "vom Host" });
    for (const p of [host, mod, guest]) expect(chat(p)).toEqual(["er stirbt*", "vom Mod", "vom Host"]);
    expect(chat(fan)).toEqual(["vom Mod", "vom Host"]);
    wait(29);
    expect(chat(fan)).toHaveLength(2);
    expect(chat(await join("spät"))).toEqual(["vom Mod", "vom Host"]);
    wait(1);
    expect(chat(fan)).toEqual(["vom Mod", "vom Host", "er stirbt"]);
    expect(chat(mod)).toEqual(["er stirbt", "vom Mod", "vom Host"]);
  });

  it("zeigt gelöschte Nachrichten und Nachrichten von Gesperrten nie", async () => {
    const [mod, guest, troll, fan] = [await join("mod"), await join("guest"), await join("troll"), await join("fan")];
    await mod.say(delay(60));
    await guest.say({ type: "chat", text: "Spoiler" });
    await mod.say({ type: "chat.delete", id: mod.last("chat")!.message.id });
    await troll.say({ type: "chat", text: "Mist" });
    await mod.say({ type: "mod.ban", userId: "troll", minutes: 10 });
    wait(120);
    expect(fan.count("chat")).toBe(0);
  });

  it("gibt beim Ausschalten alles frei und passt beim Verkürzen die Wartezeit an", async () => {
    const [mod, guest, fan] = [await join("mod"), await join("guest"), await join("fan")];
    await mod.say(delay(180));
    await guest.say({ type: "chat", text: "eins" });
    wait(20);
    await guest.say({ type: "chat", text: "zwei" });
    await mod.say(delay(30));
    wait(10);
    expect(chat(fan)).toEqual(["eins"]);
    await mod.say(delay(0));
    expect(chat(fan)).toEqual(["eins", "zwei"]);
  });

  it("zeigt neuen Mods sofort, was noch wartet", async () => {
    const [host, guest, fan] = [await join("host", "web"), await join("guest"), await join("fan")];
    await host.say(delay(30));
    await guest.say({ type: "chat", text: "geheim" });
    await host.say({ type: "host.mod", userId: "fan", mod: true });
    expect(chat(fan)).toEqual(["geheim*"]);
  });

  it("hält Nachrichten auch nach einem Neustart weiter zurück", async () => {
    const message = { id: "m", userId: "guest", name: "guest", color: "#fff", isHost: false, text: "alt", at: time - 20_000 };
    stored = { ...seed, modes: { ...seed.modes, delay: 30 }, messages: [message] };
    const fan = await join("fan");
    expect(chat(fan)).toEqual([]);
    wait(10);
    expect(chat(fan)).toEqual(["alt"]);
  });

  it("nimmt nur Schritte von 30 Sekunden bis 3 Minuten an, und nur von Host und Mods", async () => {
    for (const [seconds, ok] of [[0, true], [30, true], [180, true], [45, false], [210, false], [-30, false]] as const)
      expect(clientMessage.safeParse(delay(seconds)).success).toBe(ok);
    const guest = await join("guest");
    await guest.say(delay(30));
    expect(saved.log).toEqual([]);
  });
});

describe("Film in der Lobby (YouTube)", () => {
  beforeEach(() => {
    stored = { ...seed, provider: "youtube", url: "https://www.youtube.com/watch?v=bB9zAcIEgGc" };
  });

  it("nimmt die Führung von der Webseite an, nicht vom Plugin", async () => {
    const host = await join("host", "web");
    const plugin = await join("host", "ext");
    await host.say({ type: "host.start", delay: 3 });
    time += 4000;
    await plugin.say({ type: "host.playback", playing: false, position: 1, at: time });
    expect(host.last("playback")?.playback.playing).toBe(true);
    await host.say({ type: "host.playback", playing: false, position: 1, at: time });
    expect(host.last("playback")?.playback).toMatchObject({ playing: false, position: 1 });
  });

  it("geht auf Wunsch des Hosts zu YouTube, dann führt das Plugin", async () => {
    const host = await join("host", "web");
    const plugin = await join("host", "ext");
    const guest = await join("gast", "web");
    expect(guest.last("welcome")?.room.onYoutube).toBe(false);
    const url = stored.url!;
    await guest.say({ type: "host.content", url, onYoutube: true });
    expect(guest.last("content")).toBeUndefined();
    await host.say({ type: "host.content", url, onYoutube: true });
    expect(guest.last("content")).toMatchObject({ url, onYoutube: true });
    await host.say({ type: "host.start", delay: 3 });
    time += 4000;
    await host.say({ type: "host.playback", playing: false, position: 1, at: time });
    expect(guest.last("playback")?.playback.playing).toBe(true);
    await plugin.say({ type: "host.playback", playing: false, position: 1, at: time });
    expect(guest.last("playback")?.playback).toMatchObject({ playing: false, position: 1 });
  });

  it("lässt nur den Host führen", async () => {
    const host = await join("host", "web");
    const guest = await join("gast", "web");
    await host.say({ type: "host.start", delay: 3 });
    time += 4000;
    await guest.say({ type: "host.playback", playing: false, position: 1, at: time });
    expect(host.last("playback")?.playback.playing).toBe(true);
  });
});

describe("Mitreden", () => {
  const observer = { changed: vi.fn(), ended: () => {}, removed: () => {}, discordFor: () => null };
  const ask = (userId: string, guest = true): ClientMessage => ({ type: "host.guest", userId, guest });
  beforeEach(() => void (hub.observer = observer));

  it("fragt erst an, das sehen nur Host und Angefragte, und gilt erst nach dem Annehmen", async () => {
    const [host, ada, ben] = [await join("host"), await join("ada"), await join("ben")];
    await host.say(ask("ada"));
    const asked = [{ id: "ada", name: "ada", asked: true }];
    expect([host.last("guests")!.guests, ada.last("guests")!.guests, ben.last("guests")!.guests]).toEqual([asked, asked, []]);
    expect((await hub.seating())[0]!.guests).toEqual([]);
    await ada.say({ type: "guest.speak", speak: true });
    expect(ben.last("guests")!.guests).toEqual([{ id: "ada", name: "ada", asked: false }]);
    expect((await hub.seating())[0]!.guests).toEqual(["ada"]);
    expect(saved.guests).toEqual(["ada"]);
    expect(host.last("notice")!.text).toBe("ada redet jetzt mit.");
  });

  it("lässt nur den Host einladen und niemanden sich selbst freischalten", async () => {
    const [host, mod, ada] = [await join("host"), await join("mod"), await join("ada")];
    await mod.say(ask("ada"));
    await ada.say({ type: "guest.speak", speak: true });
    await host.say(ask("host"));
    expect([host.count("guests"), saved.guests]).toEqual([0, []]);
  });

  it("endet, wenn einer von beiden es will", async () => {
    const [host, ada] = [await join("host"), await join("ada")];
    await host.say(ask("ada"));
    await ada.say({ type: "guest.speak", speak: false });
    expect(host.last("guests")!.guests).toEqual([]);
    for (const stop of [() => ada.say({ type: "guest.speak", speak: false }), () => host.say(ask("ada", false))]) {
      time += 10_000;
      await host.say(ask("ada"));
      await ada.say({ type: "guest.speak", speak: true });
      expect(saved.guests).toEqual(["ada"]);
      await stop();
      expect(saved.guests).toEqual([]);
    }
  });

  it("nimmt höchstens vier Gäste, offene Anfragen zählen mit", async () => {
    const host = await join("host");
    for (const name of ["a", "b", "c", "d", "e"]) {
      await join(name);
      time += 10_000;
      await host.say(ask(name));
    }
    expect(host.last("guests")!.guests.map((g) => g.id)).toEqual(["a", "b", "c", "d"]);
    expect(host.last("notice")!.text).toContain("Mehr als 4");
  });

  it("nimmt Gesperrten das Rederecht und lädt sie nicht ein", async () => {
    const [host, ada] = [await join("host"), await join("ada")];
    await host.say(ask("ada"));
    await ada.say({ type: "guest.speak", speak: true });
    await host.say({ type: "mod.ban", userId: "ada", minutes: 10 });
    expect(saved.guests).toEqual([]);
    await host.say(ask("ada"));
    expect(host.last("guests")!.guests).toEqual([]);
  });

  it("behält Gäste beim Neuladen und nach einem Neustart", async () => {
    const [host, ada] = [await join("host"), await join("ada")];
    await host.say(ask("ada"));
    ada.leave();
    expect((await join("ada")).last("welcome")!.room.guests).toHaveLength(1);
    stored = { ...seed, guests: [{ id: "ada", name: "ada" }] };
    hub = new RoomHub((hub as unknown as { store: RoomStore }).store, () => time);
    expect((await join("ben")).last("welcome")!.room.guests).toEqual([{ id: "ada", name: "ada", asked: false }]);
  });
});

describe("Dauerkino", () => {
  const url = "https://www.youtube.com/watch?v=film00002aa";
  const playback = { started: true, playing: true, position: 0, at: 1_045_000 };
  it("wechselt den Film bei allen, auch im Zustand für später Kommende", async () => {
    stored = { ...seed, provider: "youtube", auto: true };
    const ada = await join("ada", "web");
    await hub.show("s1", { title: "Nachtkino", filmTitle: "Film 2", url, playback });
    const room = ada.inbox.reduce(reduceRoom, EMPTY_ROOM).room!;
    expect(room).toMatchObject({ auto: true, title: "Nachtkino", filmTitle: "Film 2", url, playback });
    expect((await join("bea", "web")).last("welcome")!.room).toMatchObject({ filmTitle: "Film 2", url, playback });
  });
  it("taucht auf Discord nicht auf", async () => {
    stored = { ...seed, auto: true };
    const discordFor = vi.fn(() => ({ linked: false, hostLinked: false, where: "away" as const, hostHere: false, guestsHere: [], url: "" }));
    hub.observer = { changed: () => {}, ended: () => {}, removed: () => {}, discordFor };
    expect((await join("ada")).last("welcome")!.room.discord).toBeNull();
    expect(await hub.seating()).toEqual([]);
  });
});

describe("Team von TeleJam", () => {
  const staff = { chefin: "admin", moni: "moderator" } as const;
  beforeEach(() => void (stored = { ...seed, staff }));
  const isBanned = (who: { last: (type: "ban") => { ban: unknown } | undefined }) => Boolean(who.last("ban")?.ban);

  it("moderiert in jedem Chat, der Host kommt gegen das Team nicht an", async () => {
    const [host, mod, moni, chefin, gast] = [await join("host"), await join("mod"), await join("moni"), await join("chefin"), await join("gast")];
    const ban = (by: typeof host, userId: string) => by.say({ type: "mod.ban", userId, minutes: 10 });
    await ban(host, "moni");
    await ban(mod, "moni");
    await ban(moni, "chefin");
    await ban(moni, "moni");
    await ban(chefin, "host");
    expect([isBanned(moni), isBanned(chefin), isBanned(host)]).toEqual([false, false, false]);
    await ban(moni, "mod");
    await ban(moni, "gast");
    expect([isBanned(mod), isBanned(gast)]).toEqual([true, true]);
  });

  it("löscht auch Nachrichten des Hosts, steuert aber nicht seinen Film", async () => {
    const [host, moni] = [await join("host"), await join("moni")];
    await host.say({ type: "chat", text: "Hallo" });
    await host.say({ type: "chat.delete", id: "gibt-es-nicht" });
    const id = moni.last("chat")!.message.id;
    await moni.say({ type: "host.end" } as ClientMessage);
    expect(saved.ended).toBe(false);
    await moni.say({ type: "chat.delete", id });
    expect(host.inbox.reduce(reduceRoom, EMPTY_ROOM).room!.messages).toEqual([]);
  });

  it("wird in offenen Räumen sofort erkannt und ist dort nicht mehr gesperrt", async () => {
    const [host, gast] = [await join("host"), await join("gast")];
    await host.say({ type: "mod.ban", userId: "gast", minutes: null });
    expect(isBanned(gast)).toBe(true);
    await hub.setStaff({ ...staff, gast: "moderator" });
    expect(isBanned(gast)).toBe(false);
    expect(host.inbox.reduce(reduceRoom, EMPTY_ROOM).room!.staff).toEqual({ ...staff, gast: "moderator" });
    await hub.setStaff(staff);
    await host.say({ type: "mod.ban", userId: "gast", minutes: null });
    expect(isBanned(gast)).toBe(true);
  });
});
