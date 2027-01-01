"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { matchVideosAction } from "@/app/staff-actions";
import { readPlaylist } from "@/lib/playlist";
import { titleGuesses } from "@/lib/video-title";
import type { FoundVideo, Match } from "@/server/match";
import { FilmArt } from "../film-art";
import { FilmAssign } from "../film-assign";
import type { NewFilm } from "./add-film";

const BATCH = 10;
/** Kürzere Videos sind meist Trailer oder Ausschnitte. */
const SHORTEST = 60 * 60;
const MAX_FSK = 12;
export const MAX_FILMS = 300;

interface Row extends FoundVideo, Omit<Match, "video"> {
  picked: boolean;
}
type Filter = "ready" | "check" | "adult" | "out";

const groupOf = (r: Row): Filter => (r.problem ? "out" : r.fsk !== null && r.fsk > MAX_FSK ? "adult" : r.sure && r.fsk !== null ? "ready" : "check");
const hint = (r: Row) =>
  r.problem ??
  (!r.hit
    ? "Kein Film erkannt. Ordne ihn selbst zu."
    : !r.sure
      ? "Titel oder Länge passen nicht ganz. Stimmt der Film?"
      : r.fsk === null
        ? "Altersfreigabe unbekannt"
        : null);

/** Liest eine ganze Playlist ein. Was sicher erkannt ist, ist vorausgewählt, den Rest entscheidet der Admin. */
export function PlaylistImport({ list, taken, onAdd, onClose }: { list: string; taken: string[]; onAdd: (films: NewFilm[]) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const skip = useRef(taken);
  const [count, setCount] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter | null>(null);
  const [assigning, setAssigning] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    const add = (next: Row[]) => !stop.signal.aborted && setRows((old) => [...old, ...next]);
    const out = (found: FoundVideo, problem: string): Row => ({ ...found, problem, hit: null, sure: false, fsk: null, picked: false });
    let waiting: FoundVideo[] = [];
    let work = Promise.resolve();
    const flush = () => {
      const batch = waiting;
      waiting = [];
      if (!batch.length) return;
      work = work.then(async () => {
        if (stop.signal.aborted) return;
        const result = await matchVideosAction(batch).catch(() => null);
        add(
          batch.map((found) => {
            const match = result?.ok ? result.matches.find((m) => m.video === found.video) : null;
            const row = { ...out(found, ""), ...(match ?? { problem: null }), picked: false };
            return { ...row, picked: groupOf(row) === "ready" };
          }),
        );
      });
    };
    setRows([]);
    setCount(null);
    setError("");
    setBusy(true);
    readPlaylist(box.current!, list, stop.signal, {
      skip: skip.current,
      onList: setCount,
      onVideo: (found) => {
        if (!found.seconds) return void add([out(found, "Lässt sich hier nicht abspielen")]);
        if (found.seconds < SHORTEST) return void add([out(found, "Kürzer als eine Stunde, wohl kein ganzer Film")]);
        waiting.push(found);
        if (waiting.length === BATCH) flush();
      },
    })
      .then(() => {
        flush();
        return work;
      })
      .catch((e: unknown) => !stop.signal.aborted && setError(e instanceof Error ? e.message : "YouTube antwortet gerade nicht."))
      .finally(() => !stop.signal.aborted && setBusy(false));
    return () => stop.abort();
  }, [list]);

  const groups = { ready: 0, check: 0, adult: 0, out: 0 };
  for (const r of rows) groups[groupOf(r)]++;
  const shown = filter ?? (groups.ready || busy ? "ready" : groups.check ? "check" : groups.adult ? "adult" : "out");
  const picked = rows.filter((r) => r.picked && r.hit);
  const room = MAX_FILMS - taken.length;
  const change = (video: string, next: Partial<Row>) => setRows((old) => old.map((r) => (r.video === video ? { ...r, ...next } : r)));

  return (
    <div className="rounded-xl bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-5">
        <div ref={box} className={`aspect-video w-56 shrink-0 overflow-hidden rounded-lg bg-black ${busy && !error ? "" : "hidden"}`} />
        <div className="min-w-0 flex-1 basis-60">
          <p role="status" className="font-semibold">
            {error || (busy ? (count === null ? "Die Playlist wird geöffnet …" : `${rows.length} von ${count} Videos geprüft`) : `${rows.length} ${rows.length === 1 ? "Video" : "Videos"} geprüft`)}
          </p>
          {busy && !error && count !== null && (
            <div aria-hidden className="mt-3 h-2 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-lilac transition-[width]" style={{ width: `${(rows.length / Math.max(count, 1)) * 100}%` }} />
            </div>
          )}
          {!error && (
            <p className="mt-2 text-sm text-muted">
              {busy ? "Lass diese Seite so lange offen." : "Was schon im Programm steht, ist ausgelassen."} Nimm nur Playlists von offiziellen Kanälen mit Lizenz.
              {count !== null && count + skip.current.length >= 200 && " YouTube gibt je Playlist höchstens 200 Videos heraus."}
            </p>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <>
          <div role="group" aria-label="Videos filtern" className="segment mt-5">
            {(
              [
                ["ready", "Erkannt"],
                ["check", "Bitte prüfen"],
                ["adult", "Ab 16"],
                ["out", "Geht nicht"],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={shown === key} onClick={() => setFilter(key)} className="choice aria-pressed:bg-text aria-pressed:text-ink">
                {label} {groups[key]}
              </button>
            ))}
          </div>
          {shown === "adult" && <p className="mt-3 text-sm text-[#f5d565]">Channels haben keine Altersprüfung. Filme ab 16 gehören dort nicht hinein.</p>}
          <ul className="mt-3 max-h-[32rem] divide-y divide-line overflow-y-auto">
            {rows
              .filter((r) => groupOf(r) === shown)
              .map((r) => (
                <li key={r.video} data-testid="playlist-video" className="py-2.5">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      aria-label={`${r.hit?.title ?? r.title} übernehmen`}
                      checked={r.picked}
                      disabled={!r.hit || shown === "out"}
                      onChange={(e) => change(r.video, { picked: e.target.checked })}
                      className="size-5 shrink-0 accent-lilac disabled:opacity-30"
                    />
                    {r.hit && (
                      <span className="relative aspect-2/3 w-10 shrink-0 overflow-hidden rounded">
                        <FilmArt film={{ title: r.hit.title, poster: r.hit.poster, backdrop: null }} kind="poster" sizes="40px" showTitle={false} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      {r.hit && (
                        <strong className="block truncate">
                          {r.hit.title} <span className="font-normal text-muted">{r.hit.year}</span>
                        </strong>
                      )}
                      <a href={`https://www.youtube.com/watch?v=${r.video}`} target="_blank" rel="noreferrer" className="block truncate text-sm text-muted hover:text-text hover:underline">
                        {[r.seconds > 0 && `${Math.round(r.seconds / 60)} Min.`, r.fsk !== null && `FSK ${r.fsk}`, r.title || "Video ohne Titel"].filter(Boolean).join(" · ")}
                      </a>
                      {hint(r) && <span className="block text-sm text-[#f5d565]">{hint(r)}</span>}
                    </span>
                    {shown !== "out" && (
                      <button
                        type="button"
                        aria-label={`Film zu „${r.title}“ zuordnen`}
                        title="Film zuordnen"
                        onClick={() => setAssigning(assigning === r.video ? null : r.video)}
                        className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-text"
                      >
                        <Pencil className="size-4" />
                      </button>
                    )}
                  </div>
                  {assigning === r.video && (
                    <div className="mb-4">
                      <FilmAssign
                        initial={titleGuesses(r.title)[0]}
                        onPick={(hit) => {
                          change(r.video, { hit, sure: true, fsk: null, picked: true });
                          setAssigning(null);
                        }}
                        onClose={() => setAssigning(null)}
                      />
                    </div>
                  )}
                </li>
              ))}
            {groups[shown] === 0 && <li className="py-6 text-muted">{busy ? "Noch nichts dabei." : "Hier ist nichts."}</li>}
          </ul>
        </>
      )}

      {picked.length > room && (
        <p role="alert" className="mt-3 text-sm text-[#ff9ca1]">
          In einen Channel passen höchstens {MAX_FILMS} Filme, hier sind noch {room} Plätze frei.
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!picked.length || busy || picked.length > room}
          onClick={() => onAdd(picked.map(({ video, seconds, hit }) => ({ video, seconds, hit: hit! })))}
          className="btn btn-primary"
        >
          {picked.length === 1 ? "1 Film" : `${picked.length} Filme`} ans Ende setzen
        </button>
        <button type="button" onClick={onClose} className="btn btn-quiet">
          {error ? "Zurück" : "Abbrechen"}
        </button>
      </div>
    </div>
  );
}
