import { netflixLink, primeLink, type Provider } from "@flickmates/shared";
import { isStreaming } from "@/lib/countries";
import { and, eq, ilike, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import type { Offers } from "@/lib/countries";
import { getDb } from "./db";
import { offersIn } from "./offers";
import { filmLinks, filmOffers, films } from "./schema";
import { hasTmdb, tmdb, TmdbError } from "./tmdb";

export type Film = typeof films.$inferSelect;

export interface FilmHit {
  key: string;
  tmdbId: number | null;
  filmId: number | null;
  title: string;
  year: number | null;
  poster: string | null;
  /** Im Land des Suchenden, null ohne Angaben */
  offers: Offers | null;
}

const IMAGE = "https://image.tmdb.org/t/p";

/** Liefert mehr Treffer als sichtbar sind, damit verfügbare Filme nach vorn rücken können. */
export async function searchFilms(query: string, country: string): Promise<FilmHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  if (hasTmdb()) {
    const data = await tmdb<{
      results: { id: number; title: string; release_date?: string; poster_path: string | null }[];
    }>("/search/movie", { query: q, include_adult: "false" });
    const offers = await offersIn(country, data.results.map((m) => m.id));
    return data.results.map((m) => ({
      key: `t${m.id}`,
      tmdbId: m.id,
      filmId: null,
      title: m.title,
      year: Number(m.release_date?.slice(0, 4)) || null,
      poster: m.poster_path && `${IMAGE}/w342${m.poster_path}`,
      offers: offers.get(m.id) ?? null,
    }));
  }
  const rows = await getDb()
    .select()
    .from(films)
    .where(ilike(films.title, `%${q.replace(/[%_\\]/g, "\\$&")}%`))
    .limit(20);
  const offers = await offersIn(country, rows.flatMap((f) => f.tmdbId ?? []));
  return rows.map((f) => ({
    key: `f${f.id}`,
    tmdbId: f.tmdbId,
    filmId: f.id,
    title: f.title,
    year: f.year,
    poster: f.poster,
    offers: (f.tmdbId && offers.get(f.tmdbId)) || null,
  }));
}

async function filmFromTmdb(tmdbId: number) {
  const m = await tmdb<{
    title: string;
    original_title: string;
    release_date?: string;
    overview: string;
    runtime: number | null;
    genres: { name: string }[];
    poster_path: string | null;
    backdrop_path: string | null;
    videos: { results: { site: string; type: string; key: string }[] };
  }>(`/movie/${tmdbId}`, { append_to_response: "videos", include_video_language: "de,en" });
  return {
    tmdbId,
    title: m.title,
    originalTitle: m.original_title,
    year: Number(m.release_date?.slice(0, 4)) || null,
    overview: m.overview,
    runtime: m.runtime,
    genres: m.genres.map((g) => g.name),
    poster: m.poster_path && `${IMAGE}/w500${m.poster_path}`,
    backdrop: m.backdrop_path && `${IMAGE}/w1280${m.backdrop_path}`,
    trailer: m.videos.results.find((v) => v.site === "YouTube" && v.type === "Trailer")?.key ?? null,
    refreshedAt: new Date(),
  };
}

/** Holt den Film aus der eigenen Datenbank oder legt ihn aus TMDB an. */
export async function ensureFilm(ref: { tmdbId?: number | null; filmId?: number | null }): Promise<Film | null> {
  const db = getDb();
  const where = ref.filmId ? eq(films.id, ref.filmId) : ref.tmdbId ? eq(films.tmdbId, ref.tmdbId) : null;
  if (!where) return null;
  const [known] = await db.select().from(films).where(where);
  if (!hasTmdb() || (known && ((known.poster && known.runtime !== null) || !known.tmdbId))) return known ?? null;
  const tmdbId = known?.tmdbId ?? ref.tmdbId;
  if (!tmdbId) return known ?? null;

  const values = await filmFromTmdb(tmdbId);
  const [film] = await db
    .insert(films)
    .values(values)
    .onConflictDoUpdate({ target: films.tmdbId, set: values })
    .returning();
  return film ?? null;
}

const WIKIDATA_PROPERTY = { netflix: "P1874", prime: "P8055" } as const;

/** Wikidata führt Netflix- und Prime-IDs neben der TMDB-ID. */
async function linkFromWikidata(tmdbId: number, provider: "netflix" | "prime"): Promise<string | null> {
  const query = `SELECT ?id WHERE { ?film wdt:P4947 "${Number(tmdbId)}"; wdt:${WIKIDATA_PROPERTY[provider]} ?id } LIMIT 1`;
  const url = `https://query.wikidata.org/sparql?${new URLSearchParams({ query, format: "json" })}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "filmabend-app/0.1 (film link lookup)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { results: { bindings: { id: { value: string } }[] } };
  const id = data.results.bindings[0]?.id.value;
  if (!id) return null;
  if (provider === "netflix") return /^\d{5,12}$/.test(id) ? netflixLink(id).url : null;
  return /^[A-Z0-9]{10,30}$/.test(id) ? primeLink(id).url : null;
}

export async function findLink(film: Film, provider: Provider): Promise<string | null> {
  // Bei YouTube wählt jeder Host sein Video selbst, fremde Links schlagen wir nicht vor.
  if (!isStreaming(provider)) return null;
  const [known] = await getDb()
    .select()
    .from(filmLinks)
    .where(and(eq(filmLinks.filmId, film.id), eq(filmLinks.provider, provider)));
  if (known) return known.url;
  if (!film.tmdbId) return null;
  const url = await linkFromWikidata(film.tmdbId, provider).catch(() => null);
  if (url) await saveLink(film.id, provider, url, "wikidata");
  return url;
}

export async function saveLink(filmId: number, provider: Provider, url: string, source: "wikidata" | "host") {
  await getDb()
    .insert(filmLinks)
    .values({ filmId, provider, url, source })
    .onConflictDoUpdate({
      target: [filmLinks.filmId, filmLinks.provider],
      set: { url, source },
      // Ein Host darf keinen Wikidata-Link für alle anderen überschreiben.
      setWhere: source === "host" ? eq(filmLinks.source, "host") : undefined,
    });
}

/** Beispielfilme, damit die Suche auch ohne TMDB-Schlüssel etwas findet. */
export async function seedFilms() {
  const db = getDb();
  const [any] = await db.select({ id: films.id }).from(films).where(isNotNull(films.tmdbId)).limit(1);
  if (any) return;
  const rows: [number, string, number, number, string[]][] = [
    [27205, "Inception", 2010, 148, ["Action", "Science Fiction", "Abenteuer"]],
    [155, "The Dark Knight", 2008, 152, ["Action", "Krimi", "Drama"]],
    [603, "Matrix", 1999, 136, ["Action", "Science Fiction"]],
    [680, "Pulp Fiction", 1994, 154, ["Thriller", "Krimi"]],
    [550, "Fight Club", 1999, 139, ["Drama"]],
    [120, "Der Herr der Ringe: Die Gefährten", 2001, 179, ["Abenteuer", "Fantasy", "Action"]],
    [475557, "Joker", 2019, 122, ["Krimi", "Thriller", "Drama"]],
    [458156, "John Wick: Kapitel 3", 2019, 131, ["Action", "Thriller", "Krimi"]],
    [546554, "Knives Out", 2019, 131, ["Komödie", "Krimi"]],
    [661374, "Glass Onion: A Knives Out Mystery", 2022, 140, ["Komödie", "Krimi"]],
  ];
  await db
    .insert(films)
    .values(rows.map(([tmdbId, title, year, runtime, genres]) => ({ tmdbId, title, year, runtime, genres })))
    .onConflictDoNothing();
}

/** Ergänzt Poster und Texte für Filme, die vor dem Eintragen des TMDB-Schlüssels angelegt wurden. */
export async function completeFilms() {
  if (!hasTmdb()) return;
  const open = await getDb()
    .select({ id: films.id })
    .from(films)
    .where(and(isNotNull(films.tmdbId), isNull(films.poster)))
    .limit(50);
  for (const { id } of open) await ensureFilm({ filmId: id });
}

/** TMDB erlaubt höchstens sechs Monate Speicherung. Wir erneuern nach drei, damit Ausfälle nicht stören. */
const REFRESH_AFTER = 90 * 24 * 60 * 60_000;
const MAX_FAILURES = 5;

/** Erneuert alte Filmdaten. Was TMDB nicht mehr kennt, behält nur Titel und Jahr, damit alte Sessions lesbar bleiben. */
export async function refreshFilms() {
  const db = getDb();
  const limit = new Date(Date.now() - REFRESH_AFTER);
  // Angaben zur Verfügbarkeit holt die nächste Suche neu, deshalb genügt hier das Löschen.
  await db.delete(filmOffers).where(lt(filmOffers.checkedAt, limit));
  if (!hasTmdb()) return;
  const old = await db
    .select({ id: films.id, tmdbId: films.tmdbId })
    .from(films)
    .where(and(isNotNull(films.tmdbId), or(isNull(films.refreshedAt), lt(films.refreshedAt, limit))))
    .orderBy(sql`${films.refreshedAt} asc nulls first`)
    .limit(1000);
  let failures = 0;
  for (const { id, tmdbId } of old) {
    try {
      await db.update(films).set(await filmFromTmdb(tmdbId!)).where(eq(films.id, id));
    } catch (error) {
      if (error instanceof TmdbError && error.status === 404)
        await db
          .update(films)
          .set({ tmdbId: null, originalTitle: null, overview: null, runtime: null, genres: [], poster: null, backdrop: null, trailer: null })
          .where(eq(films.id, id));
      // Einzelne Fehler überspringen, bei einem Ausfall morgen weitermachen.
      else if (++failures >= MAX_FAILURES) throw error;
    }
  }
}

/** TMDB-Nummern der Dienste. Prime Video wird je nach Land unter zwei Nummern geführt. */
const TMDB_PROVIDER = { netflix: "8", prime: "9|119" } as const;
/** Horror, Animation, Komödie, Liebesfilm, Science Fiction, Dokumentarfilm: gehen in reinen Beliebtheitslisten unter. */
const EXTRA_GENRES = ["27", "16", "35", "10749", "878", "99"];

/** Beliebte Filme, die in Deutschland bei Netflix und Prime Video im Abo laufen. Ohne Schlüssel die Beispielfilme. */
export async function loadCatalogue(): Promise<Film[]> {
  const db = getDb();
  if (!hasTmdb()) return db.select().from(films).limit(50);
  type Page = {
    results: {
      id: number;
      title: string;
      original_title: string;
      release_date?: string;
      overview: string;
      genre_ids: number[];
      poster_path: string | null;
      backdrop_path: string | null;
    }[];
  };
  const discover = (provider: keyof typeof TMDB_PROVIDER, params: Record<string, string>) =>
    tmdb<Page>("/discover/movie", {
      watch_region: "DE",
      with_watch_providers: TMDB_PROVIDER[provider],
      with_watch_monetization_types: "flatrate",
      sort_by: "popularity.desc",
      "vote_count.gte": "500",
      include_adult: "false",
      ...params,
    });
  const [{ genres }, ...pages] = await Promise.all([
    tmdb<{ genres: { id: number; name: string }[] }>("/genre/movie/list"),
    ...["1", "2", "3"].map((page) => discover("netflix", { page })),
    ...["1", "2"].map((page) => discover("prime", { page })),
    ...EXTRA_GENRES.map((g) => discover("netflix", { with_genres: g, "vote_count.gte": g === "99" ? "50" : "300" })),
  ]);
  const names = new Map(genres.map((g) => [g.id, g.name]));
  const found = new Map(pages.flatMap((p) => p.results).filter((m) => m.poster_path && m.backdrop_path).map((m) => [m.id, m]));
  if (!found.size) return db.select().from(films).limit(50);
  await db
    .insert(films)
    .values(
      [...found.values()].map((m) => ({
        tmdbId: m.id,
        title: m.title,
        originalTitle: m.original_title,
        year: Number(m.release_date?.slice(0, 4)) || null,
        overview: m.overview,
        genres: m.genre_ids.map((id) => names.get(id)).filter((n) => n !== undefined),
        poster: `${IMAGE}/w500${m.poster_path}`,
        backdrop: `${IMAGE}/w1280${m.backdrop_path}`,
      })),
    )
    .onConflictDoNothing();
  return db.select().from(films).where(inArray(films.tmdbId, [...found.keys()]));
}

const SUGGESTIONS = 10;
const FRESH = 6 * 60 * 60_000;
/** Antwortet TMDB nicht, bleibt es so lange beim alten Stand. */
const RETRY = 5 * 60_000;
const suggestions = new Map<string, { hits: FilmHit[]; until: number }>();

const asHit = (f: Film): FilmHit => ({ key: `f${f.id}`, tmdbId: f.tmdbId, filmId: f.id, title: f.title, year: f.year, poster: f.poster, offers: null });

/** Beliebte Filme, die im Land im Abo laufen, als Anstoß für den nächsten Jam. Ohne Schlüssel Filme aus der Datenbank. */
export async function suggestedFilms(country: string): Promise<FilmHit[]> {
  const known = suggestions.get(country);
  if (known && known.until > Date.now()) return known.hits;
  if (!hasTmdb()) return (await getDb().select().from(films).where(isNotNull(films.tmdbId)).orderBy(films.id).limit(SUGGESTIONS)).map(asHit);
  try {
    const { results } = await tmdb<{ results: { id: number; title: string; release_date?: string; poster_path: string | null }[] }>(
      "/discover/movie",
      {
        watch_region: country,
        with_watch_providers: `${TMDB_PROVIDER.netflix}|${TMDB_PROVIDER.prime}`,
        with_watch_monetization_types: "flatrate",
        sort_by: "popularity.desc",
        "vote_count.gte": "500",
        include_adult: "false",
      },
      2500,
    );
    const hits = results
      .filter((m) => m.poster_path)
      .slice(0, SUGGESTIONS)
      .map((m) => ({
        key: `t${m.id}`,
        tmdbId: m.id,
        filmId: null,
        title: m.title,
        year: Number(m.release_date?.slice(0, 4)) || null,
        poster: `${IMAGE}/w342${m.poster_path}`,
        offers: null,
      }));
    suggestions.set(country, { hits, until: Date.now() + FRESH });
    return hits;
  } catch (error) {
    console.warn(`Filmvorschläge: ${(error as Error).message}`);
    const hits = known?.hits ?? [];
    suggestions.set(country, { hits, until: Date.now() + RETRY });
    return hits;
  }
}

/** Ein Film aus einem Link wie /planen?film=27205 */
export async function filmByTmdbId(tmdbId: number, country: string): Promise<FilmHit | null> {
  const film = await ensureFilm({ tmdbId }).catch(() => null);
  return film && { ...asHit(film), offers: (await offersIn(country, [tmdbId])).get(tmdbId) ?? null };
}

/** Links für viele Filme in einer einzigen Wikidata-Abfrage. */
export async function loadLinks(list: Film[]) {
  const byTmdb = new Map(list.flatMap((f) => (f.tmdbId ? [[String(f.tmdbId), f.id] as const] : [])));
  if (!byTmdb.size) return;
  const query = `SELECT ?tmdb ?netflix ?prime WHERE {
    VALUES ?tmdb { ${[...byTmdb.keys()].map((id) => `"${id}"`).join(" ")} }
    ?film wdt:P4947 ?tmdb.
    OPTIONAL { ?film wdt:P1874 ?netflix }
    OPTIONAL { ?film wdt:P8055 ?prime }
  }`;
  const res = await fetch("https://query.wikidata.org/sparql", {
    method: "POST",
    headers: { "User-Agent": "filmabend-app/0.1 (film link lookup)", Accept: "application/sparql-results+json" },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Wikidata antwortet mit ${res.status}`);
  type Row = { tmdb: { value: string }; netflix?: { value: string }; prime?: { value: string } };
  const data = (await res.json()) as { results: { bindings: Row[] } };
  for (const { tmdb: id, netflix, prime } of data.results.bindings) {
    const filmId = byTmdb.get(id.value);
    if (!filmId) continue;
    if (netflix && /^\d{5,12}$/.test(netflix.value)) await saveLink(filmId, "netflix", netflixLink(netflix.value).url, "wikidata");
    if (prime && /^[A-Z0-9]{10,30}$/.test(prime.value)) await saveLink(filmId, "prime", primeLink(prime.value).url, "wikidata");
  }
}
