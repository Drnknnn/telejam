import { rateFilm, rateTitle, titleGuesses } from "@/lib/video-title";
import type { FilmHit } from "./films";
import { hasTmdb, tmdb } from "./tmdb";
import { checkVideo } from "./youtube";
import { videoUrl } from "./cinemas";

export interface FoundVideo {
  video: string;
  title: string;
  seconds: number;
}
export interface Match {
  video: string;
  /** Warum das Video nicht geht, sonst null */
  problem: string | null;
  hit: FilmHit | null;
  /** Titel und Länge passen */
  sure: boolean;
  /** Altersfreigabe in Deutschland, null wenn unbekannt */
  fsk: number | null;
}

const CANDIDATES = 4;

async function candidates(guess: string) {
  const { results } = await tmdb<{ results: { id: number; title: string; original_title: string }[] }>("/search/movie", { query: guess.slice(0, 100), include_adult: "false" });
  const named = results.filter((m) => rateTitle({ title: m.title, originalTitle: m.original_title }, guess) > 0);
  // Passt kein Titel, genügt der erste Treffer als Vorschlag.
  return Promise.all(
    (named.length ? named.slice(0, CANDIDATES) : results.slice(0, 1)).map(async ({ id }) => {
      const m = await tmdb<{
        title: string;
        original_title: string;
        release_date?: string;
        runtime: number | null;
        poster_path: string | null;
        release_dates: { results: { iso_3166_1: string; release_dates: { certification: string }[] }[] };
      }>(`/movie/${id}`, { append_to_response: "release_dates" });
      const ratings = (m.release_dates.results.find((r) => r.iso_3166_1 === "DE")?.release_dates ?? []).map((r) => r.certification).filter((c) => /^\d+$/.test(c));
      const hit: FilmHit = {
        key: `t${id}`,
        tmdbId: id,
        filmId: null,
        title: m.title,
        year: Number(m.release_date?.slice(0, 4)) || null,
        poster: m.poster_path && `https://image.tmdb.org/t/p/w342${m.poster_path}`,
        offers: null,
      };
      return { hit, originalTitle: m.original_title, runtime: m.runtime, fsk: ratings.length ? Math.max(...ratings.map(Number)) : null };
    }),
  );
}

async function findFilm({ title, seconds }: FoundVideo): Promise<Pick<Match, "hit" | "sure" | "fsk">> {
  let best = { hit: null as FilmHit | null, sure: false, fsk: null as number | null, score: 0 };
  if (!hasTmdb()) return best;
  for (const guess of titleGuesses(title)) {
    for (const film of await candidates(guess)) {
      const rated = rateFilm({ title: film.hit.title, originalTitle: film.originalTitle, runtime: film.runtime }, guess, seconds);
      if (rated.score > best.score) best = { hit: film.hit, fsk: film.fsk, ...rated };
    }
    if (best.sure) break;
  }
  return best;
}

/** Darf das Video bei uns laufen, und welcher Film ist es? */
export async function matchVideo(found: FoundVideo): Promise<Match> {
  const [{ problem }, film] = await Promise.all([
    checkVideo(videoUrl(found.video)),
    findFilm(found).catch(() => ({ hit: null, sure: false, fsk: null })),
  ]);
  return { video: found.video, problem, hit: film.hit, sure: film.sure, fsk: film.fsk };
}
