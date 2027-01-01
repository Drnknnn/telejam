"use client";

import { clockTime } from "@flickmates/shared";
import { ArrowDown, ArrowUp, Check, ExternalLink, GripVertical, ListStart, Pencil, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { deleteCinemaAction, saveCinemaAction, stopFilmAction } from "@/app/staff-actions";
import { BREAKS, breakImage, isBreak, type BreakKey } from "@/lib/breaks";
import { cursorAfter, lineup, pictureOf, type OnAir } from "@/lib/dauerkino";
import { dayKey } from "@/lib/days";
import type { CinemaFilm } from "@/server/cinemas";
import type { FilmHit } from "@/server/films";
import { FilmArt } from "../film-art";
import { FilmAssign } from "../film-assign";
import { Clock, useTimeZone } from "../time";
import { AddFilm } from "./add-film";
import { SureButton } from "./forms";
import { PicturePicker } from "./picture-picker";

interface Props {
  cinema: { id: string; title: string; description: string; active: boolean; breaks: string[]; image: string };
  films: CinemaFilm[];
  air: OnAir;
  /** Uhrzeit des Servers beim Aufbau der Seite */
  now: number;
}

interface Entry {
  key: string;
  id: number | null;
  video: string;
  seconds: number;
  problem: string | null;
  title: string;
  year: number | null;
  poster: string | null;
  film: { tmdbId: number | null; filmId: number | null };
}

const entryOf = (f: CinemaFilm): Entry => ({ ...f, key: String(f.id), film: { tmdbId: null, filmId: f.filmId } });
const BREAK_KEYS = Object.keys(BREAKS) as BreakKey[];

export function CinemaEditor({ cinema, films: initial, air, now }: Props) {
  const router = useRouter();
  const timeZone = useTimeZone();
  const [known, setKnown] = useState(initial);
  const [films, setFilms] = useState(() => initial.map(entryOf));
  const [stored, setStored] = useState(() => ({ ...cinema, breaks: cinema.breaks.filter(isBreak) as BreakKey[] }));
  const [room, setRoom] = useState(stored);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  /** Mit „Als Nächstes“ gewählter Film. Zählt nur, wenn der laufende nicht mehr im Programm steht. */
  const [resume, setResume] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, start] = useTransition();

  const change = (next: Partial<typeof room>) => {
    setRoom((r) => ({ ...r, ...next }));
    setDirty(true);
    setSaved(false);
  };
  const arrange = (next: (films: Entry[]) => Entry[]) => {
    setFilms(next);
    setDirty(true);
    setSaved(false);
  };
  const move = (from: number, to: number) =>
    arrange((list) => {
      if (from < 0 || to < 0 || to >= list.length) return list;
      const next = [...list];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Die Zeiten rechnen mit dem Entwurf, so wie der Server es nach dem Speichern tut.
  const resumeAt = films.findIndex((f) => f.key === resume);
  const draftAir = useMemo(() => ({ ...air, cursor: resumeAt < 0 ? cursorAfter(known, films, air) : resumeAt }), [air, known, films, resumeAt]);
  const starts = useMemo(() => {
    const entries = films.map((f, i) => ({ id: f.id, seconds: f.seconds, problem: f.problem, i }));
    return new Map(lineup(entries, draftAir, now).map(({ film, startsAt }) => [film.i, startsAt]));
  }, [films, draftAir, now]);
  const running = air.startsAt === null && air.endsAt !== null && air.endsAt > now;
  const isRunning = (f: Entry) => running && f.id !== null && f.id === air.currentId;

  const showNext = (entry: Entry) => {
    setResume(entry.key);
    arrange((list) => toFront(list, entry));
  };
  /** Direkt hinter den Film, der gerade läuft oder zuletzt lief */
  const toFront = (list: Entry[], entry: Entry) => {
    const rest = list.filter((f) => f.key !== entry.key);
    const current = rest.findIndex((f) => f.id !== null && f.id === air.currentId);
    rest.splice(current < 0 ? cursorAfter(known, rest, air) : current + 1, 0, entry);
    return rest;
  };
  const assign = (key: string, hit: FilmHit) => {
    arrange((list) =>
      list.map((f) => (f.key === key ? { ...f, title: hit.title, year: hit.year, poster: hit.poster, film: { tmdbId: hit.tmdbId, filmId: hit.filmId } } : f)),
    );
    setAssigning(null);
  };

  const save = () =>
    start(async () => {
      const { title, description, image, active, breaks } = room;
      const answer = await saveCinemaAction(cinema.id, {
        title,
        description,
        picture: image === stored.image ? null : pictureOf(image),
        active,
        breaks,
        resumeAt: resumeAt < 0 ? null : resumeAt,
        known: known.map((f) => f.id),
        films: films.map(({ id, video, seconds, film }) => ({ id, video, seconds, film })),
      }).catch(() => ({ ok: false, error: "Speichern hat nicht geklappt. Versuch es noch einmal." }) as const);
      if (!answer.ok) return setResult(answer.error);
      const next = { ...room, image: answer.image ?? image };
      setStored(next);
      setRoom(next);
      setKnown(answer.films);
      setFilms(answer.films.map(entryOf));
      setResume(null);
      setResult(null);
      setDirty(false);
      setSaved(true);
      // Kurz warten: Der Ablauf übernimmt Änderungen alle zwei Sekunden.
      setTimeout(() => router.refresh(), 2500);
    });

  const startLabel = (at: number) => {
    const day = dayKey(at, timeZone) === dayKey(now, timeZone) ? "" : new Date(at).toLocaleDateString("de-DE", { timeZone, weekday: "short" });
    return (
      <>
        {day && <span className="block text-xs text-muted">{day}</span>}
        <Clock iso={new Date(at).toISOString()} />
      </>
    );
  };
  const tool = "grid size-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-raised hover:text-text disabled:cursor-default disabled:opacity-25";
  const current = known.find((f) => f.id === air.currentId);

  return (
    <div className="space-y-14 pb-28">
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-panel p-4">
          <p>
            {!cinema.active ? (
              "Dieser Channel ist geschlossen."
            ) : running ? (
              <>
                Gerade läuft <strong>{current?.title ?? "ein Film, der nicht mehr im Programm steht"}</strong>, noch bis{" "}
                <Clock iso={new Date(air.endsAt!).toISOString()} /> Uhr.
              </>
            ) : air.startsAt ? (
              <>
                Gerade ist Pause. Weiter geht es um <Clock iso={new Date(air.startsAt).toISOString()} /> Uhr.
              </>
            ) : (
              "Der Channel öffnet sich gerade."
            )}
          </p>
          {running && (
            <SureButton
              label="Film abbrechen"
              sure="Wirklich abbrechen?"
              action={async () => {
                const answer = await stopFilmAction(cinema.id);
                setTimeout(() => router.refresh(), 2500);
                return answer;
              }}
            />
          )}
        </div>
        <PicturePicker key={stored.image} name={room.title} image={room.image} onPick={(image) => change({ image })} />
        <label className="block">
          <span className="mb-1.5 block font-semibold">Titel</span>
          <input value={room.title} onChange={(e) => change({ title: e.target.value })} maxLength={40} className="field" />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-semibold">Beschreibung</span>
          <textarea value={room.description} onChange={(e) => change({ description: e.target.value })} maxLength={500} rows={3} className="field" />
        </label>
        <label className="flex cursor-pointer items-center gap-3">
          <input type="checkbox" checked={room.active} onChange={(e) => change({ active: e.target.checked })} className="size-5 accent-lilac" />
          <span>
            <strong>Geöffnet</strong> <span className="text-muted">Beim Schließen endet der laufende Film sofort.</span>
          </span>
        </label>
      </section>

      <section>
        <h3 className="display text-3xl">Programm</h3>
        <p className="mt-2 mb-5 text-muted">
          {films.length} {films.length === 1 ? "Film" : "Filme"}, {Math.round(films.reduce((sum, f) => sum + f.seconds, 0) / 3600)} Stunden. Danach beginnt es von
          vorn. Was gerade läuft, spielt auch nach einer Änderung zu Ende.
        </p>
        <ol className="divide-y divide-line border-y border-line">
          {films.map((f, i) => (
            <li
              key={f.key}
              data-testid="cinema-film"
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                const from = films.findIndex((x) => x.key === dragged);
                if (from !== i) move(from, i);
              }}
              onDrop={(e) => e.preventDefault()}
              className={`py-2.5 ${dragged === f.key ? "opacity-40" : ""}`}
            >
              <div className="flex items-center gap-3">
                <span
                  draggable
                  aria-hidden
                  title="Ziehen zum Verschieben"
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setDragImage(e.currentTarget.closest("li")!, 10, 20);
                    setDragged(f.key);
                  }}
                  onDragEnd={() => setDragged(null)}
                  className="cursor-grab py-3 text-muted hover:text-text max-sm:hidden"
                >
                  <GripVertical className="size-5" />
                </span>
                <span className="w-14 shrink-0 font-semibold tabular-nums">
                  {isRunning(f) ? <span className="text-lilac">Läuft</span> : room.active && starts.has(i) ? startLabel(starts.get(i)!) : "–"}
                </span>
                <span className="relative aspect-2/3 w-10 shrink-0 overflow-hidden rounded">
                  <FilmArt film={{ title: f.title, poster: f.poster, backdrop: null }} kind="poster" sizes="40px" showTitle={false} />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{f.title}</strong>
                  <span className="text-sm text-muted">
                    {[f.year, clockTime(f.seconds)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="flex flex-wrap justify-end max-sm:w-20">
                  <button type="button" aria-label={`${f.title} nach oben`} title="Nach oben" disabled={i === 0} onClick={() => move(i, i - 1)} className={tool}>
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" aria-label={`${f.title} nach unten`} title="Nach unten" disabled={i === films.length - 1} onClick={() => move(i, i + 1)} className={tool}>
                    <ArrowDown className="size-4" />
                  </button>
                  <button type="button" aria-label={`${f.title} als Nächstes zeigen`} title="Als Nächstes zeigen" disabled={isRunning(f)} onClick={() => showNext(f)} className={tool}>
                    <ListStart className="size-4" />
                  </button>
                  <a href={`https://www.youtube.com/watch?v=${f.video}`} target="_blank" rel="noreferrer" aria-label={`Video zu ${f.title} bei YouTube`} title="Video bei YouTube" className={tool}>
                    <ExternalLink className="size-4" />
                  </a>
                  <button type="button" aria-label={`Anderen Film zu ${f.title} zuordnen`} title="Anderen Film zuordnen" onClick={() => setAssigning(assigning === f.key ? null : f.key)} className={tool}>
                    <Pencil className="size-4" />
                  </button>
                  <button type="button" aria-label={`${f.title} entfernen`} title="Entfernen" onClick={() => arrange((list) => list.filter((x) => x.key !== f.key))} className={tool}>
                    <Trash2 className="size-4" />
                  </button>
                </span>
              </div>
              {f.problem && (
                <p className="mt-2 flex items-start gap-2 text-sm text-[#f5d565]">
                  <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> Wird übersprungen: {f.problem}
                </p>
              )}
              {assigning === f.key && (
                <div className="mb-4">
                  <FilmAssign initial={f.title} onPick={(hit) => assign(f.key, hit)} onClose={() => setAssigning(null)} />
                </div>
              )}
            </li>
          ))}
        </ol>
        <h4 className="mt-8 mb-3 text-lg font-semibold">Filme hinzufügen</h4>
        <AddFilm
          taken={films.map((f) => f.video)}
          onAdd={(added, next) => {
            const entries = added.map(
              ({ video, seconds, hit }): Entry => ({ key: `neu-${video}`, id: null, video, seconds, problem: null, title: hit.title, year: hit.year, poster: hit.poster, film: { tmdbId: hit.tmdbId, filmId: hit.filmId } }),
            );
            if (next) for (const entry of entries) showNext(entry);
            else arrange((list) => [...list, ...entries]);
          }}
        />
      </section>

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="display text-3xl">Pausenbilder</h3>
            <p className="mt-2 text-muted">Sie wechseln sich bis zum nächsten Film ab, alle 20 Sekunden.</p>
          </div>
          <button type="button" onClick={() => change({ breaks: room.breaks.length === BREAK_KEYS.length ? [] : BREAK_KEYS })} className="btn btn-quiet">
            {room.breaks.length === BREAK_KEYS.length ? "Keins auswählen" : "Alle auswählen"}
          </button>
        </div>
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {BREAK_KEYS.map((key) => {
            const on = room.breaks.includes(key);
            return (
              <li key={key}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => change({ breaks: BREAK_KEYS.filter((k) => (k === key ? !on : room.breaks.includes(k))) })}
                  className="group w-full cursor-pointer text-left"
                >
                  <span className={`relative block aspect-video overflow-hidden rounded-lg ring-lilac ${on ? "ring-2" : "opacity-45 group-hover:opacity-80"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={breakImage(key)} alt="" loading="lazy" className="size-full object-cover" />
                    {on && (
                      <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-lilac text-plum">
                        <Check aria-hidden className="size-4" strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span className="mt-2 block text-sm font-semibold">{BREAKS[key].name}</span>
                  <span className="block text-sm text-muted">{BREAKS[key].line}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h3 className="display text-3xl">Channel löschen</h3>
        <p className="mt-2 mb-4 text-muted">Das entfernt auch Programm, Chat und Follower. Willst du nur eine Weile pausieren, schließ den Channel stattdessen.</p>
        <SureButton label="Channel löschen" sure="Wirklich löschen?" action={() => deleteCinemaAction(cinema.id)} />
      </section>

      {(dirty || saved || result) && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-raised px-4 py-3 max-md:bottom-16">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-3">
            <p role="status" className={`min-w-0 flex-1 ${result ? "text-[#ff9ca1]" : "text-muted"}`}>
              {result ?? (saved ? "Gespeichert." : "Noch nicht gespeichert")}
            </p>
            {dirty && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setFilms(known.map(entryOf));
                    setRoom(stored);
                    setResume(null);
                    setDirty(false);
                    setResult(null);
                  }}
                  className="btn btn-quiet"
                >
                  Verwerfen
                </button>
                <button type="button" disabled={busy} onClick={save} className="btn btn-primary">
                  {busy ? "Speichert …" : "Speichern"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
