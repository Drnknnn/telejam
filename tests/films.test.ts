import { eq } from "drizzle-orm";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { refreshFilms } from "../apps/web/src/server/films";
import { filmOffers, films } from "../apps/web/src/server/schema";

const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60_000);
const asked: number[] = [];
let answer: (id: number) => number;

const byTmdb = async (id: number) => (await getDb().select().from(films).where(eq(films.tmdbId, id)))[0];

beforeAll(async () => {
  Object.assign(process.env, { DATABASE_URL: "", DATA_DIR: join(dir, "db") });
  process.chdir(join(root, "apps/web")); // Dort liegen die Migrationen.
  await migrateDb();
}, 30_000);

beforeEach(async () => {
  process.env.TMDB_API_KEY = "test";
  asked.length = 0;
  answer = () => 200;
  await getDb().delete(films);
  await getDb().delete(filmOffers);
  vi.stubGlobal("fetch", async (url: URL) => {
    const id = Number(url.pathname.split("/").pop());
    asked.push(id);
    const body = { title: `Neu ${id}`, original_title: `New ${id}`, release_date: "2001-02-03", overview: "Neuer Text", runtime: 99, genres: [{ name: "Drama" }], poster_path: "/neu.jpg", backdrop_path: null, videos: { results: [] } };
    return new Response(JSON.stringify(body), { status: answer(id) });
  });
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  process.chdir(root);
  delete process.env.TMDB_API_KEY;
  rmSync(dir, { recursive: true, force: true });
});

describe("Auffrischung der Filmdaten", () => {
  it("erneuert nur alte Filme und solche ohne Datum", async () => {
    await getDb().insert(films).values([
      { tmdbId: 1, title: "Alt", refreshedAt: daysAgo(100) },
      { tmdbId: 2, title: "Ohne Datum", refreshedAt: null },
      { tmdbId: 3, title: "Frisch" },
      { title: "Ohne TMDB", refreshedAt: daysAgo(100) },
    ]);
    await refreshFilms();
    expect(asked).toEqual([2, 1]);
    expect(await byTmdb(1)).toMatchObject({ title: "Neu 1", overview: "Neuer Text", runtime: 99, year: 2001 });
    expect((await byTmdb(1))!.refreshedAt!.getTime()).toBeGreaterThan(daysAgo(1).getTime());
    expect((await byTmdb(3))!.title).toBe("Frisch");
    await refreshFilms();
    expect(asked).toHaveLength(2);
  });

  it("behält von verschwundenen Filmen nur Titel und Jahr", async () => {
    answer = () => 404;
    const [film] = await getDb()
      .insert(films)
      .values({ tmdbId: 4, title: "Weg", year: 1999, overview: "Text", poster: "p", genres: ["Drama"], refreshedAt: daysAgo(100) })
      .returning();
    await refreshFilms();
    const [left] = await getDb().select().from(films).where(eq(films.id, film!.id));
    expect(left).toMatchObject({ title: "Weg", year: 1999, tmdbId: null, overview: null, poster: null, genres: [] });
  });

  it("überspringt einzelne Fehler, hört bei einem Ausfall aber auf", async () => {
    const list = [11, 12, 13, 14, 15, 16, 17].map((tmdbId) => ({ tmdbId, title: "Alt", refreshedAt: daysAgo(100 + 20 - tmdbId) }));
    await getDb().insert(films).values(list);
    answer = (id) => (id === 11 ? 500 : 200);
    await refreshFilms();
    expect((await byTmdb(11))!.title).toBe("Alt");
    expect((await byTmdb(17))!.title).toBe("Neu 17");

    await getDb().update(films).set({ title: "Alt", refreshedAt: daysAgo(100) });
    asked.length = 0;
    answer = () => 503;
    await expect(refreshFilms()).rejects.toThrow("503");
    expect(asked).toHaveLength(5);
    expect((await getDb().select().from(films)).every((f) => f.title === "Alt")).toBe(true);
  });

  it("löscht alte Angaben zur Verfügbarkeit, auch ohne Schlüssel", async () => {
    delete process.env.TMDB_API_KEY;
    const row = { netflix: ["DE"], prime: [] };
    await getDb().insert(filmOffers).values([{ ...row, tmdbId: 1, checkedAt: daysAgo(100) }, { ...row, tmdbId: 2, checkedAt: daysAgo(2) }]);
    await getDb().insert(films).values({ tmdbId: 1, title: "Alt", refreshedAt: daysAgo(100) });
    await refreshFilms();
    expect((await getDb().select().from(filmOffers)).map((r) => r.tmdbId)).toEqual([2]);
    expect(asked).toEqual([]);
  });
});
