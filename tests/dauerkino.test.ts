import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseFilmLink } from "../packages/shared/src";
import { cursorAfter, lineup, nextStart } from "../apps/web/src/lib/dauerkino";
import { sessionStatus } from "../apps/web/src/lib/status";
import { cinemaPlans, createCinema, deleteCinema, loadCinemas, moveCinema, saveCinema, seedCinemas, stopFilm, type CinemaInput } from "../apps/web/src/server/cinemas";
import { createDauerkino } from "../apps/web/src/server/dauerkino";
import { CINEMA_TEXT, DAUERKINO_FILMS, DAUERKINO_ROOMS, type ChannelFilm } from "../apps/web/src/server/dauerkino-films";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { createHostWatch } from "../apps/web/src/server/host-watch";
import type { NextFilm } from "../apps/web/src/server/rooms";
import { avatars, cinemas, films, messages, user, watchSessions } from "../apps/web/src/server/schema";
import type { Account } from "../apps/web/src/server/staff";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
/** 20:10 Uhr, der erste Film beginnt also um 21 Uhr. */
const START = Date.UTC(2030, 0, 1, 20, 10);
const NINE = Date.UTC(2030, 0, 1, 21);
const MINUTE = 60_000;
const ROOM = "dauerkino-action";
/** 100 Minuten lang */
const film = (n: number, seconds = 6000): ChannelFilm => ({ video: `film0000${n}aa`, seconds, tmdbId: n, title: `Film ${n}`, year: 2000 + n, genres: ["Action"] });
const list = [film(1), film(2), film(3)];
let time: number;
let dead: string[];
let shown: [string, NextFilm][];
let ended: string[];
let admin: Account;
const hub = {
  show: async (id: string, next: NextFilm) => void shown.push([id, next]),
  end: async (id: string) => {
    ended.push(id);
    await getDb().update(watchSessions).set({ endedAt: new Date(time) }).where(eq(watchSessions.id, id));
  },
};
const kino = () =>
  createDauerkino(hub, {
    now: () => time,
    check: async (url) => ({ problem: dead.some((v) => url.includes(v)) ? "weg" : null }),
    seed: () => seedCinemas({ action: list, komoedie: list, mystery: list, abenteuer: list }),
  });
const row = async () => (await getDb().select().from(watchSessions).where(eq(watchSessions.id, ROOM)))[0]!;
/** Gezeigter Film und wie viele Minuten nach 21 Uhr er beginnt */
const on = async () => {
  const s = await row();
  return [Number(parseFilmLink(s.url!)!.contentId[8]), (s.startedAt!.getTime() - NINE) / MINUTE];
};
const at = (minutes: number) => void (time = NINE + minutes * MINUTE);
const room = async () => (await loadCinemas([ROOM]))[0]!;
const input = async (more: Partial<CinemaInput> = {}): Promise<CinemaInput> => {
  const { cinema, films } = await room();
  return {
    title: cinema.title,
    description: cinema.description,
    picture: null,
    active: true,
    breaks: ["oma"],
    resumeAt: null,
    known: films.map((f) => f.id),
    films: films.map((f) => ({ id: f.id, video: f.video, seconds: f.seconds, film: { tmdbId: null, filmId: f.filmId } })),
    ...more,
  };
};

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db"), TMDB_API_KEY: "", ADMIN_USERS: "" });
  process.chdir(join(root, "apps/web"));
  await migrateDb();
  admin = (await getDb().insert(user).values({ id: "chefin", name: "Chefin", username: "chefin", role: "admin" }).returning())[0]!;
  vi.spyOn(console, "warn").mockImplementation(() => {});
}, 30_000);
afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(async () => {
  [time, dead, shown, ended] = [START, [], [], []];
  await getDb().delete(user).where(like(user.id, "dauerkino-%"));
});

describe("Ablauf", () => {
  it("öffnet jeden Raum sofort und beginnt zur vollen Stunde", async () => {
    await kino()();
    expect(await on()).toEqual([1, 0]);
    expect(await getDb().select().from(watchSessions)).toHaveLength(DAUERKINO_ROOMS.length);
    expect((await row()).playback).toEqual({ started: true, playing: true, position: 0, at: NINE });
    expect(sessionStatus(await row(), time)).toBe("live");
    expect((await getDb().select().from(films).where(eq(films.tmdbId, 1)))[0]).toMatchObject({ title: "Film 1", runtime: 100 });
  });

  it("macht nach jedem Film bis zur nächsten vollen Stunde Pause und fängt am Schluss von vorn an", async () => {
    const tick = kino();
    await tick();
    at(0);
    await tick();
    expect((await room()).cinema.nextId).toBeNull();
    time = NINE + 100 * MINUTE + 2000;
    await tick();
    expect(await on()).toEqual([1, 0]);
    time += 1000;
    await tick();
    expect(await on()).toEqual([2, 120]);
    expect(shown.at(-1)![1]).toMatchObject({ filmTitle: "Film 2", playback: { position: 0, at: NINE + 120 * MINUTE } });
    for (const minutes of [120, 221, 240, 341]) {
      at(minutes);
      await tick();
    }
    expect(await on()).toEqual([1, 360]);
  });

  it("läuft nach einem Neustart weiter, ohne den Film zu unterbrechen", async () => {
    const tick = kino();
    await tick();
    at(0);
    await tick();
    at(50);
    shown = [];
    await kino()();
    expect([await on(), shown]).toEqual([[1, 0], []]);
  });

  it("beginnt nach einem langen Ausfall zur nächsten vollen Stunde mit dem nächsten Film", async () => {
    await kino()();
    at(1000);
    const tick = kino();
    await tick();
    await tick();
    expect(await on()).toEqual([2, 1020]);
  });

  it("überspringt verschwundene Videos, bis sie wieder da sind", async () => {
    const tick = kino();
    dead = ["film00001aa"];
    await tick();
    expect(await on()).toEqual([2, 0]);
    expect((await room()).films.map((f) => f.problem)).toEqual(["weg", null, null]);
    dead = [];
    for (const minutes of [0, 101, 120, 221]) {
      at(minutes);
      await tick();
    }
    expect(await on()).toEqual([1, 240]);
    expect((await room()).films.every((f) => !f.problem)).toBe(true);
  });

  it("versucht es später erneut, wenn gerade kein Video geht", async () => {
    const tick = kino();
    dead = ["film"];
    await tick();
    time += 59_000;
    dead = [];
    await tick();
    expect(await row()).toBeUndefined();
    time += 1000;
    await tick();
    expect(await on()).toEqual([1, 0]);
  });

  it("löscht beim Filmwechsel Nachrichten, die älter als ein Tag sind", async () => {
    const tick = kino();
    await tick();
    at(0);
    await tick();
    at(101);
    const ago = (hours: number) => new Date(time - hours * 3_600_000);
    await getDb().insert(messages).values([
      { id: "alt", sessionId: ROOM, userId: "chefin", text: "alt", createdAt: ago(25) },
      { id: "neu", sessionId: ROOM, userId: "chefin", text: "neu", createdAt: ago(1) },
    ]);
    await tick();
    expect((await getDb().select().from(messages)).map((m) => m.id)).toEqual(["neu"]);
  });

  it("endet nicht, weil kein Host da ist", async () => {
    await kino()();
    const end = vi.fn();
    const check = createHostWatch({ hostHere: async () => false, viewers: async () => 3, end }, () => time);
    for (const minutes of [1, 20, 60]) {
      at(minutes);
      await check();
    }
    expect(end).not.toHaveBeenCalled();
  });

  it("lässt beim Umstieg den Film aus der Zeit vor der Verwaltung zu Ende laufen", async () => {
    const startedAt = new Date(START);
    await getDb().insert(user).values({ id: ROOM, name: "Dauerkino Action", username: "dauerkino.action" });
    await getDb().insert(watchSessions).values({
      id: ROOM,
      hostId: ROOM,
      provider: "youtube",
      title: "Dauerkino Action",
      description: CINEMA_TEXT,
      url: "https://www.youtube.com/watch?v=film00002aa",
      startsAt: startedAt,
      startedAt,
      playback: { started: true, playing: true, position: 0, at: START },
    });
    const tick = kino();
    time = START + 30 * MINUTE;
    await tick();
    expect(await on()).toEqual([2, -50]);
    time = START + 101 * MINUTE;
    await tick();
    expect(await on()).toEqual([3, 60]);
  });
});

describe("Verwaltung", () => {
  const names = async () => (await room()).films.map((f) => f.title);

  it("übernimmt Titel, Reihenfolge und Zuordnung, ohne den laufenden Film zu stören", async () => {
    const tick = kino();
    await tick();
    at(10);
    await tick();
    const draft = await input({ title: "Nachtkino", description: "Nur nachts" });
    draft.films = [draft.films[2]!, { ...draft.films[0]!, film: draft.films[1]!.film }, draft.films[1]!];
    expect(await saveCinema(admin, ROOM, draft)).toBeNull();
    await tick();
    expect(await names()).toEqual(["Film 3", "Film 2", "Film 2"]);
    expect(await on()).toEqual([1, 0]);
    expect(await row()).toMatchObject({ title: "Nachtkino", description: "Nur nachts", filmId: draft.films[2]!.film.filmId });
    expect(shown.at(-1)![1]).toMatchObject({ title: "Nachtkino", filmTitle: "Film 2" });
    expect((await getDb().select().from(user).where(eq(user.id, ROOM)))[0]!.name).toBe("Nachtkino");
  });

  it("tauscht in der Pause den angekündigten Film, aber nicht die Uhrzeit", async () => {
    const tick = kino();
    await tick();
    const draft = await input();
    draft.films.reverse();
    expect(await saveCinema(admin, ROOM, draft)).toBeNull();
    time = NINE - 5000;
    await tick();
    expect(await on()).toEqual([3, 0]);
  });

  it("macht nach dem Entfernen des laufenden Films mit dessen Nachfolger weiter", async () => {
    const tick = kino();
    for (const minutes of [-50, 0, 101, 120]) {
      at(minutes);
      await tick();
    }
    const draft = await input();
    draft.films.splice(1, 1);
    expect(await saveCinema(admin, ROOM, draft)).toBeNull();
    await tick();
    expect(await on()).toEqual([2, 120]);
    expect((await room()).cinema.cursor).toBe(1);
    expect(await saveCinema(admin, ROOM, await input({ resumeAt: 0 }))).toBeNull();
    at(221);
    await tick();
    expect(await on()).toEqual([1, 240]);
  });

  it("schließt und öffnet einen Raum", async () => {
    const tick = kino();
    await tick();
    at(0);
    await tick();
    expect(await saveCinema(admin, ROOM, await input({ active: false }))).toBeNull();
    await tick();
    await tick();
    expect(ended).toEqual([ROOM]);
    at(70);
    expect(await saveCinema(admin, ROOM, await input())).toBeNull();
    await tick();
    expect(await on()).toEqual([2, 120]);
    expect((await row()).endedAt).toBeNull();
  });

  it("bricht einen Film ab", async () => {
    const tick = kino();
    await tick();
    at(0);
    await tick();
    at(30);
    await stopFilm(admin, ROOM);
    // now() kommt hier aus der Datenbank und liegt weit vor der Testzeit.
    await tick();
    expect(await on()).toEqual([2, 60]);
  });

  it("lehnt Veraltetes, Leeres und Unbefugte ab", async () => {
    await kino()();
    expect(await saveCinema(admin, ROOM, await input({ known: [] }))).toMatch(/inzwischen/);
    expect(await saveCinema(admin, ROOM, await input({ films: [] }))).toMatch(/mindestens einen Film/);
    const draft = await input();
    draft.films[0] = { ...draft.films[0]!, video: "anderesvid1" };
    expect(await saveCinema(admin, ROOM, draft)).toMatch(/passt nicht/);
    expect(await saveCinema({ ...admin, role: "moderator" }, ROOM, await input())).toMatch(/nur Admins/);
  });

  it("nimmt eigene Bilder, behält sie beim Speichern und räumt sie beim Wechsel zum Zeichen weg", async () => {
    await kino()();
    const imageOf = async (id: string) => (await loadCinemas([id]))[0]!.image;
    const own = `data:image/webp;base64,${Buffer.from("bild").toString("base64")}`;
    expect(await saveCinema(admin, ROOM, await input({ picture: own }))).toBeNull();
    const image = await imageOf(ROOM);
    expect(image).toMatch(/^\/avatar\//);
    expect(await saveCinema(admin, ROOM, await input({ title: "Anders" }))).toBeNull();
    expect(await imageOf(ROOM)).toBe(image);
    expect(await saveCinema(admin, ROOM, await input({ picture: "horror" }))).toBeNull();
    expect(await imageOf(ROOM)).toBe("/dauerkino/horror.svg");
    expect(await getDb().select().from(avatars)).toEqual([]);
    const made = (await createCinema(admin, "Mit Bild", own)) as { id: string };
    expect(await imageOf(made.id)).toMatch(/^\/avatar\//);
    await deleteCinema(admin, made.id);
    expect(await getDb().select().from(avatars)).toEqual([]);
  });

  it("legt Räume an, ordnet und löscht sie", async () => {
    await kino()();
    const made = (await createCinema(admin, "TeleJam Horror", "horror")) as { id: string };
    expect((await loadCinemas()).at(-1)!.cinema).toMatchObject({ id: made.id, active: false, position: 4 });
    await moveCinema(admin, made.id, -1);
    expect((await loadCinemas()).map((r) => r.cinema.id).indexOf(made.id)).toBe(3);
    for (const { cinema } of (await loadCinemas()).slice(1)) expect(await deleteCinema(admin, cinema.id)).toBeNull();
    expect(await deleteCinema(admin, ROOM)).toMatch(/letzte Channel/);
    expect(await getDb().select().from(cinemas)).toHaveLength(1);
  });
});

describe("Ansage", () => {
  it("nennt in der Pause die Uhrzeit und danach die nächsten Filme", async () => {
    const tick = kino();
    await tick();
    const minutes = (iso: string | null) => iso && (Date.parse(iso) - NINE) / MINUTE;
    const plan = async () => (await cinemaPlans([ROOM], 5, time)).get(ROOM)!;
    expect(minutes((await plan()).breakUntil)).toBe(0);
    expect((await plan()).next.map((n) => [n.title, minutes(n.startsAt)])).toEqual([["Film 2", 120], ["Film 3", 240]]);
    at(0);
    await tick();
    expect((await plan()).breakUntil).toBeNull();
    expect((await plan()).next.map((n) => [n.title, minutes(n.startsAt)])).toEqual([["Film 2", 120], ["Film 3", 240]]);
  });

  it("rechnet mit vollen Stunden und lässt gesperrte Videos aus", () => {
    expect(nextStart(NINE - 20_000)).toBe(NINE);
    expect(nextStart(NINE - 10_000)).toBe(NINE + 60 * MINUTE);
    const entries = [1, 2, 3].map((id) => ({ id, seconds: 3600, problem: id === 3 ? "weg" : null }));
    const air = { currentId: 1, endsAt: NINE + 5 * MINUTE, cursor: 0, startsAt: null };
    expect(lineup(entries, air, START).map(({ film, startsAt }) => [film.id, (startsAt - NINE) / MINUTE])).toEqual([[2, 60], [1, 180]]);
    expect(cursorAfter(entries, [{ id: 3 }, { id: null }], air)).toBe(0);
    expect(cursorAfter(entries, [{ id: null }, { id: 2 }], air)).toBe(1);
  });
});

it("hat ein Anfangsprogramm mit gültigen Videos und ohne Wiederholungen", () => {
  const all = Object.values(DAUERKINO_FILMS).flat();
  for (const f of all) expect(parseFilmLink(`https://www.youtube.com/watch?v=${f.video}`)?.contentId).toBe(f.video);
  expect(new Set(all.map((f) => f.tmdbId)).size).toBe(all.length);
  expect(all.every((f) => f.seconds > 3600 && f.seconds < 4 * 3600)).toBe(true);
});
