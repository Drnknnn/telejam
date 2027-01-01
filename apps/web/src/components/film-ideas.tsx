import Link from "next/link";
import type { FilmHit } from "@/server/films";
import { FilmArt } from "./film-art";

/** Blendet aus, was nicht in volle Reihen passt: am Handy zwei Reihen zu dritt, sonst eine. */
const fits = (i: number) => (i < 6 ? "" : i < 8 ? "hidden @5xl:block" : "hidden @7xl:block");

/** Filmplakate, die direkt zum Planen führen. */
export function FilmIdeas({ films }: { films: FilmHit[] }) {
  return (
    <div className="@container">
      <ul className="grid grid-cols-3 gap-x-4 gap-y-5 @2xl:grid-cols-6 @5xl:grid-cols-8 @7xl:grid-cols-10">
        {films.map((film, i) => (
          <li key={film.key} className={fits(i)}>
            <Link href={`/planen?film=${film.tmdbId}`} aria-label={`Jam mit ${film.title} planen`} className="group block">
              <span className="relative block aspect-2/3 overflow-hidden rounded-lg bg-panel ring-lilac group-hover:ring-2">
                <FilmArt film={{ ...film, backdrop: null }} kind="poster" sizes="(min-width: 1024px) 180px, 30vw" />
              </span>
              <span className="mt-2 block truncate text-sm font-semibold group-hover:text-lilac">{film.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
