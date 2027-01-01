"use client";

import { Play } from "lucide-react";
import { useState } from "react";

/** Lädt den YouTube-Player erst nach einem Klick. Vorher gehen keine Daten an Google. */
export function Trailer({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet px-5 py-3 text-base">
        <Play className="size-5 fill-current" /> Trailer bei YouTube ansehen
      </button>
    );
  return (
    <iframe
      title={`Trailer zu ${title}`}
      src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      className="aspect-video w-full max-w-3xl rounded-xl"
    />
  );
}
