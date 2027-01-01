"use client";

import { useState } from "react";
import type { SessionCardData } from "@/server/queries";
import { SessionGrid } from "./session-card";

/** Laufende Jams, nach Genre eingrenzbar, ohne die Startseite zu verlassen. */
export function LiveNow({ sessions, genres }: { sessions: SessionCardData[]; genres: string[] }) {
  const [wanted, setGenre] = useState<string>();
  // Endet der letzte Jam eines Genres, verschwindet auch sein Knopf.
  const genre = wanted && genres.includes(wanted) ? wanted : undefined;
  return (
    <>
      {genres.length > 1 && (
        <div role="group" aria-label="Genre" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6">
          {[undefined, ...genres].map((g) => (
            <button
              key={g ?? ""}
              type="button"
              onClick={() => setGenre(g)}
              aria-pressed={g === genre}
              className="shrink-0 cursor-pointer rounded-full bg-panel px-4 py-2 text-sm font-semibold hover:bg-raised aria-pressed:bg-text aria-pressed:text-ink"
            >
              {g ?? "Alle Genres"}
            </button>
          ))}
        </div>
      )}
      <SessionGrid sessions={genre ? sessions.filter((s) => s.film.genres.includes(genre)) : sessions} rows={2} />
    </>
  );
}
