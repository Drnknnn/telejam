import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { guessCountry } from "../apps/web/src/lib/countries";
import { availableOn, byOffer } from "../apps/web/src/lib/offers";
import { getDb, migrateDb } from "../apps/web/src/server/db";
import { offersIn } from "../apps/web/src/server/offers";
import { filmOffers } from "../apps/web/src/server/schema";

describe("Vorgeschlagenes Land", () => {
  it("nimmt erst die IP, dann die Zeitzone, dann die Sprache", () => {
    expect(guessCountry({ ip: "CH", timeZone: "Europe/Berlin", language: "en-US" })).toBe("CH");
    expect(guessCountry({ timeZone: "Europe/Vienna", language: "en-US" })).toBe("AT");
    expect(guessCountry({ language: "fr-CH,fr;q=0.9" })).toBe("CH");
    expect(guessCountry({ language: "de" })).toBe("DE");
  });
  it("kennt verschiedene Namen einer Zeitzone", () => {
    for (const timeZone of ["Asia/Kolkata", "Asia/Calcutta"]) expect(guessCountry({ timeZone })).toBe("IN");
  });
  it("übersteht unbrauchbare Angaben", () => {
    expect(guessCountry({ ip: "XX", timeZone: "Quatsch/Zone", language: "*" })).toBe("DE");
    expect(guessCountry({})).toBe("DE");
  });
});

describe("Reihenfolge der Treffer", () => {
  const hit = (id: string, netflix: boolean, prime: boolean) => ({ id, offers: { netflix, prime, youtube: false } });
  const ids = (list: { id: string }[]) => list.map((h) => h.id).join("");
  it("zeigt Filme bei eingeschalteten Diensten zuerst", () => {
    const hits = [hit("a", false, false), hit("b", false, true), hit("c", true, false)];
    expect(ids(byOffer(hits, ["netflix"]))).toBe("cab");
    expect(ids(byOffer(hits, ["prime"]))).toBe("bac");
    expect(ids(byOffer(hits, ["netflix", "prime"]))).toBe("bca");
    expect(ids(byOffer(hits, ["demo"]))).toBe("abc");
  });
  it("lässt den besten Treffer nie verschwinden", () => {
    const hits = [hit("x", false, false), ..."abcdefghijkl".split("").map((id) => hit(id, true, false))];
    expect(ids(byOffer(hits, ["netflix"]))).toBe("abcdefgx");
  });
});

describe("Wahl des Dienstes", () => {
  it("lässt nur eingeschaltete Dienste zu, bei denen der Film läuft", () => {
    const none = { netflix: false, prime: false, youtube: false };
    const both = { ...none, netflix: true, prime: true };
    expect(availableOn(both, ["netflix", "prime"])).toEqual(["netflix", "prime"]);
    expect(availableOn(both, ["prime"])).toEqual(["prime"]);
    expect(availableOn({ ...none, prime: true }, ["netflix"])).toEqual([]);
    expect(availableOn(none, ["netflix", "demo"])).toEqual(["demo"]);
    expect(availableOn({ ...none, youtube: true }, ["netflix", "youtube"])).toEqual(["youtube"]);
    expect(availableOn(both, ["youtube"])).toEqual([]);
  });
  it("sperrt nichts, wenn Angaben fehlen", () => {
    expect(availableOn(null, ["netflix", "prime"])).toEqual(["netflix", "prime"]);
  });
});

describe("Angaben zur Verfügbarkeit", () => {
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "flickmates-test-"));
  const answer = (results: object) => new Response(JSON.stringify({ results }));
  const request = vi.fn<(url: URL) => Promise<Response>>();

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("DATA_DIR", join(dir, "db"));
    vi.stubEnv("TMDB_API_KEY", "test");
    vi.stubGlobal("fetch", request);
    process.chdir(join(root, "apps/web")); // Dort liegen die Migrationen.
    await migrateDb();
  }, 30_000);
  // Mit Klammern, denn eine zurückgegebene Funktion ruft Vitest nach dem Test auf.
  beforeEach(() => {
    request.mockReset();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true });
  });

  it("zählt nur Abos, bei YouTube die kostenlosen Filme von Netzkino, und fragt jeden Film einmal am Tag ab", async () => {
    request.mockImplementation(async () =>
      answer({
        DE: { flatrate: [{ provider_id: 119 }], ads: [{ provider_id: 28 }], buy: [{ provider_id: 8 }] },
        CH: { flatrate: [{ provider_id: 8 }], ads: [{ provider_id: 192 }] },
        US: { rent: [{ provider_id: 9 }] },
      }),
    );
    expect((await offersIn("DE", [1])).get(1)).toEqual({ netflix: false, prime: true, youtube: true });
    expect((await offersIn("CH", [1])).get(1)).toEqual({ netflix: true, prime: false, youtube: false });
    expect((await offersIn("US", [1])).get(1)).toEqual({ netflix: false, prime: false, youtube: false });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("nimmt bei einem Ausfall alte Angaben, erfindet keine und wartet mit neuen Anfragen", async () => {
    await getDb().insert(filmOffers).values({ tmdbId: 2, netflix: ["DE"], prime: [], checkedAt: new Date(0) });
    request.mockRejectedValue(new Error("nicht erreichbar"));
    const offers = await offersIn("DE", [2, 3]);
    expect(offers.get(2)).toEqual({ netflix: true, prime: false, youtube: false });
    expect(offers.has(3)).toBe(false);
    await offersIn("DE", [3]);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
