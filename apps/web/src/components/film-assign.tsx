"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { searchFilmsAction } from "@/app/actions";
import type { FilmHit } from "@/server/films";
import { FilmHitButton } from "./film-hit";

const VISIBLE = 8;

interface Props {
  onPick: (film: FilmHit) => void;
  onClose: () => void;
  /** Vorschlag für die Suche, zum Beispiel aus dem Titel des Videos */
  initial?: string;
}

/** Sucht den Film zu einem YouTube-Video. Wo er sonst läuft, spielt dabei keine Rolle. */
export function FilmAssign({ onPick, onClose, initial = "" }: Props) {
  const [query, setQuery] = useState(initial);
  const [hits, setHits] = useState<FilmHit[] | null>(null);
  const [error, setError] = useState("");
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current;
    setError("");
    if (query.trim().length < 2) return setHits(null);
    const timer = setTimeout(async () => {
      const result = await searchFilmsAction(query).catch(() => ({ ok: false, error: "Die Filmsuche antwortet gerade nicht." }) as const);
      if (id !== request.current) return;
      if (result.ok) setHits(result.hits.slice(0, VISIBLE));
      else setError(result.error);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="mt-6">
      <div className="relative">
        <Search aria-hidden className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <input
          autoFocus
          aria-label="Film zum Video suchen"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
            if (e.key === "Escape") onClose();
          }}
          maxLength={100}
          placeholder="Welcher Film ist das?"
          autoComplete="off"
          className="field pl-12"
        />
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[#ff9ca1]">
          {error}
        </p>
      )}
      {hits && (
        <ul className="mt-6 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4">
          {hits.map((hit) => (
            <li key={hit.key}>
              <FilmHitButton hit={{ ...hit, offers: null }} active={["youtube"]} onPick={() => onPick(hit)} />
            </li>
          ))}
          {hits.length === 0 && <li className="col-span-full text-muted">Kein Film mit diesem Titel gefunden.</li>}
        </ul>
      )}
    </div>
  );
}
