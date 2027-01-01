import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import * as q from "../apps/web/src/server/queries";
import { videoCover } from "../apps/web/src/lib/video";
import { films, follows, reminders, user, watchSessions } from "../apps/web/src/server/schema";

const MINUTE = 60_000;
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
let filmId = 0;

beforeAll(async () => {
  process.env.DATABASE_URL = "";
  process.env.DATA_DIR = join(dir, "db");
  process.chdir(join(root, "apps/web")); // Dort liegen die Migrationen.
  await migrateDb();
  const db = getDb();
  await db.insert(user).values(["host", "gast", "fremd"].map((id) => ({ id, name: id, username: id, email: `${id}@example.test` })));
  const [film] = await db.insert(films).values({ title: "Testfilm", genres: ["Drama"] }).returning();
  filmId = film!.id;
  const now = Date.now();
  const base = { hostId: "host", filmId, provider: "netflix" as const };
  const past = { startsAt: new Date(now - 6000 * MINUTE), startedAt: new Date(now - 6000 * MINUTE), endedAt: new Date(now - 5900 * MINUTE) };
  await db.insert(watchSessions).values([
    { ...base, id: "offen", title: "Offener Abend", startsAt: new Date(now + 60 * MINUTE) },
    { ...base, id: "privat", title: "Geheimer Abend", isPrivate: true, startsAt: new Date(now + 60 * MINUTE) },
    { ...base, id: "privat-live", title: "Geheim live", isPrivate: true, startsAt: new Date(now - 5 * MINUTE), startedAt: new Date(now) },
    { ...base, ...past, id: "offen-alt", title: "Alt" },
    { ...base, ...past, id: "privat-alt", title: "Geheim alt", isPrivate: true },
  ]);
  await db.insert(follows).values({ followerId: "fremd", hostId: "host" });
  await db.insert(reminders).values({ userId: "gast", sessionId: "privat" });
}, 30_000);

afterAll(() => {
  process.chdir(root);
  rmSync(dir, { recursive: true, force: true });
});

const ids = (list: { id: string }[]) => list.map((s) => s.id).sort();

describe("Private Sessions", () => {
  it("fehlen in allen öffentlichen Listen", async () => {
    expect(ids(await q.upcomingSessions())).toEqual(["offen"]);
    expect(ids(await q.filmSessions(filmId))).toEqual(["offen"]);
    expect(ids((await q.search("Abend")).sessions)).toEqual(["offen"]);
    expect(ids((await q.search("Testfilm")).sessions)).toEqual(["offen"]);
  });

  it("sieht im Profil nur der Host selbst", async () => {
    for (const viewer of [undefined, "fremd", "gast"]) {
      expect(ids(await q.hostSessions("host", viewer))).toEqual(["offen"]);
      expect(ids(await q.pastSessions("host", viewer))).toEqual(["offen-alt"]);
    }
    expect(ids(await q.hostSessions("host", "host"))).toEqual(["offen", "privat", "privat-live"]);
    expect(ids(await q.pastSessions("host", "host"))).toEqual(["offen-alt", "privat-alt"]);
  });

  it("verraten Followern nicht, dass der Host gerade live ist", async () => {
    expect((await q.followedHosts("fremd")).map((h) => h.live)).toEqual([false]);
  });

  it("stehen bei Host und zugesagten Gästen unter den eigenen Abenden", async () => {
    expect(ids(await q.joinedSessions("host"))).toEqual(["offen", "privat", "privat-live"]);
    expect(ids(await q.joinedSessions("gast"))).toEqual(["privat"]);
    expect(await q.joinedSessions("fremd")).toEqual([]);
  });

  it("öffnen sich über den Link", async () => {
    expect((await q.sessionDetails("privat", "fremd"))?.session.isPrivate).toBe(true);
  });
});

describe("Sessions mit einem beliebigen YouTube-Video", () => {
  const url = "https://www.youtube.com/watch?v=bB9zAcIEgGc";
  beforeAll(async () => {
    await getDb()
      .insert(watchSessions)
      .values({ id: "video", hostId: "gast", provider: "youtube", url, title: "Katzenvideos", startsAt: new Date(Date.now() + 60 * MINUTE) });
  });

  it("stehen mit Titel und Vorschaubild in den Listen", async () => {
    const [session] = await q.hostSessions("gast");
    expect(session?.film).toMatchObject({ id: null, title: "Katzenvideos", backdrop: videoCover(url) });
    expect(ids((await q.search("Katzen")).sessions)).toEqual(["video"]);
    expect((await q.sessionDetails("video"))?.film.title).toBe("Katzenvideos");
  });

  it("landen nicht bei den Filmen", async () => {
    expect((await q.search("Katzen")).films).toEqual([]);
  });

  it("bekommen nur bei YouTube-Links ein Bild", () => {
    expect(videoCover(url)).toBe("https://i.ytimg.com/vi/bB9zAcIEgGc/maxresdefault.jpg");
    expect(videoCover("https://www.netflix.com/watch/81458416")).toBeNull();
    expect(videoCover(null)).toBeNull();
  });
});

describe("YouTube-Video mit zugeordnetem Film", () => {
  it("zählt wie jede andere Session zum Film und behält den Link", async () => {
    const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    await getDb().insert(watchSessions).values({ id: "zugeordnet", hostId: "host", filmId, provider: "youtube", url, title: "Mit Film", startsAt: new Date(Date.now() + 60 * MINUTE) });
    expect(ids(await q.filmSessions(filmId))).toContain("zugeordnet");
    const details = await q.sessionDetails("zugeordnet");
    expect(details?.film).toMatchObject({ id: filmId, title: "Testfilm" });
    expect(details?.session.url).toBe(url);
  });
});
