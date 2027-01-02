"use client";

import { parseFilmLink, parsePlaylist } from "@flickmates/shared";
import { useState, useTransition } from "react";
import { checkVideoAction } from "@/app/actions";
import type { FilmHit } from "@/server/films";
import { titleGuesses } from "@/lib/video-title";
import { FilmAssign } from "../film-assign";
import { PlaylistImport } from "./playlist-import";
import { ONLY_ON_YOUTUBE, VideoPreview } from "./video-preview";

export interface NewFilm {
  video: string;
  seconds: number;
  hit: FilmHit;
}

interface Props {
  /** Videos, die schon im Programm stehen */
  taken: string[];
  onAdd: (films: NewFilm[], next: boolean) => void;
}

/** Video oder Playlist einfügen, ansehen, Filme zuordnen. Ins Programm kommen sie erst mit dem letzten Klick. */
export function AddFilm({ taken, onAdd }: Props) {
  const [link, setLink] = useState("");
  const [video, setVideo] = useState<{ id: string; title: string } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [hit, setHit] = useState<FilmHit | null>(null);
  const [error, setError] = useState("");
  const [playlist, setPlaylist] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const list = parsePlaylist(link);
  const single = parseFilmLink(link)?.provider === "youtube";

  const reset = () => {
    setLink("");
    setPlaylist(null);
    setVideo(null);
    setSeconds(0);
    setHit(null);
    setError("");
  };
  const check = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (list && !single) return setPlaylist(list);
    start(async () => {
      const result = await checkVideoAction(link).catch(() => ({ ok: false, error: "Das Video ließ sich nicht prüfen." }) as const);
      if (!result.ok) return setError(result.error);
      if (result.onYoutube) return setError(ONLY_ON_YOUTUBE);
      const id = parseFilmLink(result.url)!.contentId;
      if (taken.includes(id)) return setError("Dieses Video steht schon im Programm.");
      setSeconds(0);
      setHit(null);
      setVideo({ id, title: result.title ?? "" });
    });
  };
  const add = (next: boolean) => {
    onAdd([{ video: video!.id, seconds, hit: hit! }], next);
    reset();
  };

  if (playlist)
    return (
      <PlaylistImport
        list={playlist}
        taken={taken}
        onClose={reset}
        onAdd={(films) => {
          onAdd(films, false);
          reset();
        }}
      />
    );
  if (!video)
    return (
      <form onSubmit={check}>
        <div className="flex flex-wrap gap-2">
          <input value={link} onChange={(e) => setLink(e.target.value)} required maxLength={2000} aria-label="YouTube-Link" placeholder="Link zu einem YouTube-Video oder einer Playlist" autoComplete="off" className="field min-w-0 flex-1 basis-64" />
          <button disabled={busy} className="btn btn-primary">
            {list ? (single ? "Nur dieses Video" : "Playlist einlesen") : "Prüfen"}
          </button>
          {list && single && (
            <button type="button" disabled={busy} onClick={() => setPlaylist(list)} className="btn btn-quiet">
              Ganze Playlist
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
            {error}
          </p>
        )}
        <p className="mt-3 text-sm text-muted">
          Nimm nur ganze Filme von offiziellen Kanälen mit Lizenz, zum Beispiel Netzkino oder Moviedome, und höchstens FSK 12. Channels
          laufen rund um die Uhr ohne Altersprüfung.
        </p>
      </form>
    );
  return (
    <div className="rounded-xl bg-panel p-4 sm:p-5">
      <div className="grid gap-5 md:grid-cols-2">
        <VideoPreview video={video.id} onLength={setSeconds} onProblem={setError} />
        <div className="min-w-0">
          <p className="font-semibold break-words">{video.title || "Video ohne Titel"}</p>
          {error && (
            <p role="alert" className="mt-1 text-sm text-[#ff9ca1]">
              {error}
            </p>
          )}
          <p hidden={Boolean(error)} className="mt-1 text-sm text-muted">{seconds ? `${Math.round(seconds / 60)} Minuten` : "Länge wird ermittelt. Falls das dauert, starte das Video kurz."}</p>
          {hit && (
            <p className="mt-4">
              Film: <strong>{hit.title}</strong> <span className="text-muted">{hit.year}</span>{" "}
              <button type="button" onClick={() => setHit(null)} className="cursor-pointer text-lilac hover:underline">
                Ändern
              </button>
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={!hit || !seconds} onClick={() => add(true)} className="btn btn-primary">
              Als Nächstes zeigen
            </button>
            <button type="button" disabled={!hit || !seconds} onClick={() => add(false)} className="btn btn-quiet">
              Ans Ende
            </button>
            <button type="button" onClick={reset} className="btn text-muted hover:text-text">
              Verwerfen
            </button>
          </div>
        </div>
      </div>
      {!hit && !error && <FilmAssign key={video.id} initial={titleGuesses(video.title)[0]} onPick={setHit} onClose={reset} />}
    </div>
  );
}
