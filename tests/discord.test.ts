import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerMessage } from "../packages/shared/src";
import { DiscordRooms, type DiscordServer } from "../apps/web/src/server/discord/rooms";
import type { Seating } from "../apps/web/src/server/rooms";

let time = 0;
let jams: Seating[];
let voice: Map<string, string>;
let channels: Map<string, { name: string; speakers: string[] }>;
/** Wer beim letzten Betreten eines Kanals nicht sprechen durfte */
let silenced: Set<string>;
let moves: string[];
let told: Record<string, Extract<ServerMessage, { type: "discord" }>["discord"]>;
let discord: DiscordRooms;
let full = false;

const jam = (sessionId: string, hostId: string, users: Record<string, number>, banned: string[] = [], guests: string[] = []): Seating => ({
  sessionId, title: `Jam ${sessionId}`, hostId, users: new Map(Object.entries(users)), banned: new Set(banned), guests,
});
const server: DiscordServer = {
  foyer: "foyer",
  url: "https://discord.test/foyer",
  voiceOf: (id) => voice.get(id) ?? null,
  occupants: (channel) => [...voice].filter(([, c]) => c === channel).map(([id]) => id),
  move: async (id, channel) => {
    if (!voice.has(id)) throw new Error("nicht im Sprachkanal");
    moves.push(`${id}>${channel}`);
    if (channel) voice.set(id, channel);
    else voice.delete(id);
    if (channels.get(channel ?? "")?.speakers.includes(id)) silenced.delete(id);
    else silenced.add(id);
  },
  openRoom: async (sessionId, name, speakers) => {
    if (full) throw new Error("zu viele Kanäle");
    channels.set(`raum-${sessionId}`, { name, speakers });
    return `raum-${sessionId}`;
  },
  setSpeakers: async (channel, speakers) => {
    if (full) throw new Error("keine Rechte");
    channels.get(channel)!.speakers = speakers;
  },
  isSilenced: (id) => silenced.has(id),
  closeRoom: async (channel) => {
    expect(server.occupants(channel)).toEqual([]);
    channels.delete(channel);
  },
};
const make = () => new DiscordRooms({ seating: async () => jams, tell: async (s, u, m) => void (m.type === "discord" && (told[`${s} ${u}`] = m.discord)) }, server, () => time, 0);
/** Der Abgleich und das, was er angestoßen hat */
const settle = async () => {
  await discord.sync();
  await new Promise((r) => setTimeout(r));
  await discord.sync();
};

beforeEach(async () => {
  time = 1_000_000;
  silenced = new Set();
  [jams, voice, channels, moves, told, full] = [[jam("a", "host", { host: 1, gast: 2, ohne: 3 })], new Map(), new Map(), [], {}, false];
  discord = make();
  discord.setLinks(new Map([["host", "D-host"], ["gast", "D-gast"]]));
});

describe("Räume auf Discord", () => {
  it("öffnet zum Jam einen Raum, in dem nur der Host spricht, und holt Wartende aus dem Foyer", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    expect([...channels]).toEqual([["raum-a", { name: "Jam a", speakers: ["D-host"] }]]);
    expect(voice.get("D-gast")).toBe("raum-a");
    expect(told["a gast"]).toEqual({ linked: true, hostLinked: true, where: "room", hostHere: true, guestsHere: [], url: server.url });
    expect(told["a ohne"]).toMatchObject({ linked: false, where: "away", hostHere: true });
  });

  it("öffnet den Raum erst, wenn der Host in Discord ist, und lässt bis dahin alle, wo sie sind", async () => {
    voice.set("D-gast", "anderer-kanal");
    await settle();
    expect([channels.size, moves.length]).toEqual([0, 0]);
    expect(told["a gast"]).toMatchObject({ where: "waiting", hostHere: false });
    voice.set("D-host", "foyer");
    await settle();
    expect([voice.get("D-host"), voice.get("D-gast")]).toEqual(["raum-a", "raum-a"]);
  });

  it("öffnet keinen Raum, solange der Host nur in Discord, aber nicht in der Lobby ist", async () => {
    jams = [jam("a", "host", { gast: 2 })];
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    expect(channels.size).toBe(0);
  });

  it("holt aus fremden Kanälen nur einmal je Jam", async () => {
    voice.set("D-gast", "anderer-kanal").set("D-host", "foyer");
    await settle();
    voice.set("D-gast", "anderer-kanal");
    await settle();
    expect(voice.get("D-gast")).toBe("anderer-kanal");
    expect(told["a gast"]).toMatchObject({ where: "away" });
    voice.set("D-gast", "foyer");
    await settle();
    expect(voice.get("D-gast")).toBe("raum-a");
  });

  it("lässt den Raum offen, wenn der Host aus Discord fliegt", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    voice.delete("D-host");
    await settle();
    expect(voice.get("D-gast")).toBe("raum-a");
    expect(told["a gast"]).toMatchObject({ where: "room", hostHere: false });
  });

  it("rührt ohne Jam niemanden in fremden Kanälen an", async () => {
    jams = [];
    voice.set("D-gast", "anderer-kanal");
    await settle();
    expect(moves).toEqual([]);
  });

  it("zieht beim Wechsel in den neuen Jam um und am Ende zurück ins Foyer", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer").set("D-host2", "foyer");
    await settle();
    discord.setLinks(new Map([["host", "D-host"], ["gast", "D-gast"], ["host2", "D-host2"]]));
    jams = [jam("a", "host", { host: 1, gast: 2 }), jam("b", "host2", { host2: 1, gast: 9 })];
    await settle();
    expect(voice.get("D-gast")).toBe("raum-b");
    jams = [jams[0]!];
    jams[0]!.users.delete("gast");
    discord.ended("b");
    await settle();
    expect(voice.get("D-gast")).toBe("foyer");
    expect([...channels.keys()]).toEqual(["raum-a"]);
  });

  it("wirft beim Neuladen der Seite niemanden raus, räumt danach aber auf", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    moves = [];
    jams = [];
    time += 5000;
    await settle();
    expect(moves).toEqual([]);
    time += 20_000;
    await settle();
    expect(channels.size).toBe(0);
    expect([...voice.values()]).toEqual(["foyer", "foyer"]);
  });

  it("bringt Gesperrte sofort ins Foyer", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    jams = [jam("a", "host", { host: 1, gast: 2 }, ["gast"])];
    await settle();
    expect(voice.get("D-gast")).toBe("foyer");
  });

  it("trennt ein gelöstes Konto von unseren Kanälen", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    discord.removed("gast");
    await settle();
    expect(voice.has("D-gast")).toBe(false);
  });

  it("öffnet ohne verbundenen Host keinen Raum", async () => {
    discord.setLinks(new Map([["gast", "D-gast"]]));
    voice.set("D-gast", "foyer");
    await settle();
    expect(channels.size).toBe(0);
    expect(discord.discordFor("gast", jams[0]!)).toMatchObject({ linked: true, hostLinked: false });
    expect(discord.discordFor("host", jams[0]!)).toMatchObject({ linked: false });
  });

  it("behält Räume über einen Neustart und löscht sie, wenn niemand wiederkommt", async () => {
    voice.set("D-gast", "raum-a");
    channels.set("raum-a", { name: "Jam a", speakers: ["D-host", "D-gast"] });
    jams = [];
    discord = make();
    discord.setLinks(new Map([["host", "D-host"], ["gast", "D-gast"]]));
    discord.adopt([{ sessionId: "a", channel: "raum-a" }]);
    await settle();
    expect(moves).toEqual([]);
    time += 21_000;
    await settle();
    expect([channels.size, voice.get("D-gast")]).toEqual([0, "foyer"]);
  });

  it("lässt einen Gast mitreden und nimmt ihm das Rederecht wieder", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    expect(silenced.has("D-gast")).toBe(true);
    moves = [];
    jams[0]!.guests = ["gast", "ohne"];
    await settle();
    await settle();
    expect(channels.get("raum-a")!.speakers).toEqual(["D-host", "D-gast"]);
    // Das neue Recht griff nicht sofort, also einmal kurz raus und wieder rein. Der Host bleibt ungestört.
    expect(moves).toEqual(["D-gast>foyer", "D-gast>raum-a"]);
    expect(silenced.has("D-gast")).toBe(false);
    expect(told["a ohne"]).toMatchObject({ hostHere: true, guestsHere: ["gast"] });
    jams[0]!.guests = [];
    await settle();
    await settle();
    expect(channels.get("raum-a")!.speakers).toEqual(["D-host"]);
    expect([voice.get("D-gast"), silenced.has("D-gast")]).toEqual(["raum-a", true]);
  });

  it("verschiebt niemanden, wenn das Rederecht sofort gilt", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    moves = [];
    jams[0]!.guests = ["gast"];
    silenced.delete("D-gast");
    await settle();
    await settle();
    expect(moves).toEqual([]);
  });

  it("entzieht Gesperrten das Rederecht", async () => {
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    jams[0]!.guests = ["gast"];
    await settle();
    expect(channels.get("raum-a")!.speakers).toEqual(["D-host", "D-gast"]);
    jams = [jam("a", "host", { host: 1, gast: 2 }, ["gast"], ["gast"])];
    await settle();
    expect(channels.get("raum-a")!.speakers).toEqual(["D-host"]);
  });

  it("gleicht das Rederecht nach einem Neustart ab", async () => {
    voice.set("D-host", "raum-a").set("D-gast", "raum-a");
    channels.set("raum-a", { name: "Jam a", speakers: ["D-host", "D-gast"] });
    discord = make();
    discord.setLinks(new Map([["host", "D-host"], ["gast", "D-gast"]]));
    discord.adopt([{ sessionId: "a", channel: "raum-a" }]);
    await settle();
    expect(channels.get("raum-a")!.speakers).toEqual(["D-host"]);
  });

  it("versucht es nach einem Fehler erst später wieder", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    full = true;
    voice.set("D-gast", "foyer").set("D-host", "foyer");
    await settle();
    expect(warn).toHaveBeenCalledTimes(1);
    full = false;
    time += 61_000;
    await settle();
    expect(voice.get("D-gast")).toBe("raum-a");
    warn.mockRestore();
  });
});
