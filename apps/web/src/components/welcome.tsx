"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { welcomedAction } from "@/app/actions";
import type { FilmHit } from "@/server/films";
import type { SessionCardData } from "@/server/queries";
import { FilmArt } from "./film-art";
import { JoinButton } from "./join-button";
import { JamTime } from "./session-card";

interface Props {
  name: string;
  films: FilmHit[];
  /** Geplante Jams zum Zusagen. Gibt es keine, laufende oder Channels */
  jams: SessionCardData[];
  joined: string[];
}

/** Empfängt neue Leute auf der Startseite: einen Jam planen oder bei einem zusagen. Kommt nur einmal. */
export function Welcome({ name, films, jams, joined }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
    // Sonst läge der Fokus sichtbar auf dem Schließen-Knopf.
    dialog.current?.focus();
  }, []);

  const close = () => dialog.current?.close();
  const planned = jams[0]?.status === "planned";

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="welcome-title"
      onClose={() => void welcomedAction()}
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-3xl border border-line bg-panel text-text shadow-2xl outline-none backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <h2 id="welcome-title" className="display text-4xl break-words sm:text-5xl">
            Willkommen, {name}!
          </h2>
          <button type="button" aria-label="Schließen" onClick={close} className="-mt-1 -mr-2 cursor-pointer rounded-full p-2 text-muted hover:bg-line hover:text-text">
            <X className="size-5" />
          </button>
        </div>
        <p className="mt-3 text-muted">
          Ein Jam ist ein Filmabend mit Host: Bei allen läuft derselbe Film zur selben Zeit, mit Chat daneben. Womit fängst du an?
        </p>

        <section className="mt-6">
          <h3 className="text-lg font-bold">Plane deinen ersten Jam</h3>
          {films.length > 0 && (
            <ul className="mt-3 grid grid-cols-4 gap-3">
              {films.map((film) => (
                <li key={film.key}>
                  <Link
                    href={`/planen?film=${film.tmdbId}`}
                    onClick={close}
                    aria-label={`Jam mit ${film.title} planen`}
                    title={film.title}
                    className="relative block aspect-2/3 overflow-hidden rounded-lg bg-night ring-lilac hover:ring-2"
                  >
                    <FilmArt film={{ ...film, backdrop: null }} kind="poster" sizes="130px" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link href="/planen" onClick={close} className="btn btn-primary mt-4 w-full py-3 text-base">
            Jam planen
          </Link>
        </section>

        {jams.length > 0 && (
          <section className="mt-7">
            <h3 className="text-lg font-bold">{planned ? "Oder sag bei einem zu" : "Oder schau gleich irgendwo rein"}</h3>
            <ul className="mt-2 divide-y divide-line">
              {jams.map((jam) => (
                <li key={jam.id} className="flex items-center gap-3 py-3">
                  <span className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-md bg-night max-sm:hidden">
                    <FilmArt film={jam.film} kind="backdrop" sizes="80px" showTitle={false} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate">{jam.film.title}</strong>
                    <span className="block truncate text-sm text-muted">
                      {jam.host.name} · <JamTime session={jam} />
                    </span>
                  </span>
                  {jam.status === "planned" ? (
                    <JoinButton sessionId={jam.id} joined={joined.includes(jam.id)} className={joined.includes(jam.id) ? "" : "bg-raised! text-text! hover:bg-line!"} />
                  ) : (
                    <Link href={`/s/${jam.id}`} onClick={close} className="btn btn-quiet shrink-0">
                      Reinschauen
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-5 flex flex-wrap justify-between gap-x-6 gap-y-2 text-sm">
          <Link href="/hilfe" onClick={close} className="text-lilac hover:underline">
            So geht’s: Plugin, Discord und mehr
          </Link>
          <button type="button" onClick={close} className="cursor-pointer text-muted hover:text-text hover:underline">
            Erst mal umsehen
          </button>
        </p>
      </div>
    </dialog>
  );
}
