"use client";

import { PROVIDER_NAMES } from "@flickmates/shared";
import { StaffIcon } from "@flickmates/shared/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import type { SessionCardData } from "@/server/queries";
import { FilmArt } from "./film-art";
import { HostAvatar } from "./host-avatar";
import { JoinButton } from "./join-button";
import { ProviderLogo } from "./provider-logo";
import { Clock, When } from "./time";

interface Props {
  sessions: SessionCardData[];
  /** Alle laufenden und geplanten Jams als „id:status“ */
  current: string[];
  /** Jams, zu denen man schon zugesagt hat */
  joined: string[];
  userId: string | undefined;
}

/**
 * Die Seite aktualisiert sich alle 20 Sekunden. Damit dabei nichts unter den Augen wegspringt, bleibt die
 * erste Auswahl samt Reihenfolge stehen, nur Beendetes fällt heraus. Bleibt zu wenig übrig, kommt die neue.
 */
function useSteady(sessions: SessionCardData[], current: string[]) {
  const [first] = useState(sessions);
  const fresh = new Map(sessions.map((s) => [s.id, s]));
  const kept = first.map((s) => fresh.get(s.id) ?? s).filter((s) => current.includes(`${s.id}:${s.status}`));
  return kept.length >= Math.min(3, sessions.length) ? kept : sessions;
}

/** Karussell mit laufenden und geplanten Jams. Geblättert wird per Pfeil, Punkt, Wischen oder Tastatur. */
export function Featured({ sessions: latest, current, joined, userId }: Props) {
  const sessions = useSteady(latest, current);
  const track = useRef<HTMLUListElement>(null);
  const [scrolled, setScrolled] = useState(0);
  const at = Math.min(scrolled, sessions.length - 1);
  const show = (index: number) => {
    const el = track.current;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollTo({ left: ((index + sessions.length) % sessions.length) * el.clientWidth, behavior: calm ? "auto" : "smooth" });
  };
  const arrow = "grid size-11 cursor-pointer place-items-center rounded-full bg-ink/80 text-text hover:bg-raised";
  return (
    <section aria-roledescription="Karussell" aria-label="Ausgewählte Jams" className="relative">
      <ul
        ref={track}
        tabIndex={-1}
        onScroll={(e) => setScrolled(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-2xl bg-panel [scrollbar-width:none]"
      >
        {sessions.map((s, i) => (
          <li
            key={s.id}
            inert={i !== at}
            aria-label={`${i + 1} von ${sessions.length}`}
            className="relative flex w-full shrink-0 snap-center snap-always flex-col sm:min-h-[25rem] sm:justify-center"
          >
            <div className="relative aspect-video w-full sm:absolute sm:inset-y-0 sm:right-0 sm:aspect-auto sm:w-[68%]">
              <FilmArt film={s.film} kind="backdrop" sizes="(min-width: 640px) 60vw, 100vw" priority={i === 0} showTitle={false} />
              <div className="absolute inset-0 bg-linear-to-t from-panel to-transparent to-40% sm:bg-linear-to-r sm:to-60%" />
            </div>
            <Slide session={s} joined={joined.includes(s.id)} own={s.host.id === userId} first={i === 0} />
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <div className="mt-2 flex items-center justify-center gap-1 sm:absolute sm:right-5 sm:bottom-5 sm:mt-0 sm:gap-3">
          <button type="button" aria-label="Zurück" onClick={() => show(at - 1)} className={`${arrow} max-sm:hidden`}>
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex rounded-full sm:bg-ink/80 sm:px-2">
            {sessions.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`${s.film.title} mit ${s.host.name} zeigen`}
                aria-current={i === at ? "true" : undefined}
                onClick={() => show(i)}
                className="group grid h-11 w-6 cursor-pointer place-items-center"
              >
                <span className="size-2 rounded-full bg-text/35 transition-all group-hover:bg-text/70 group-aria-[current]:w-5 group-aria-[current]:bg-text" />
              </button>
            ))}
          </div>
          <button type="button" aria-label="Weiter" onClick={() => show(at + 1)} className={`${arrow} max-sm:hidden`}>
            <ChevronRight className="size-5" />
          </button>
        </div>
      )}
    </section>
  );
}

function Slide({ session: s, joined, own, first }: { session: SessionCardData; joined: boolean; own: boolean; first: boolean }) {
  const planned = s.status === "planned";
  const Title = first ? "h1" : "h2";
  const big = "px-6 py-3 text-base";
  return (
    <div className="relative flex flex-1 flex-col items-start gap-4 px-5 pt-1 pb-6 sm:max-w-[34rem] sm:flex-none sm:px-10 sm:py-20">
      <p className="flex flex-wrap items-center gap-x-2 font-semibold">
        {s.breakUntil ? (
          <span>
            Pause bis <Clock iso={s.breakUntil} /> Uhr
          </span>
        ) : s.status === "live" ? (
          <>
            <span aria-hidden className={`size-2.5 rounded-full ${s.auto ? "bg-lilac" : "bg-live"}`} />
            {s.auto ? "Läuft rund um die Uhr" : "Live"}{s.viewers > 0 && ` · ${s.viewers.toLocaleString("de-DE")} schauen`}
          </>
        ) : (
          <>
            {s.status === "open" && <span className="text-lilac-light">Lobby offen ·</span>}
            <When iso={s.startsAt} />
            {s.going > 0 && <span className="font-normal text-muted">· {s.going.toLocaleString("de-DE")} dabei</span>}
          </>
        )}
      </p>
      <Title className="display line-clamp-3 pb-1 text-4xl text-balance sm:text-5xl xl:text-6xl">{s.film.title}</Title>
      <Link href={`/u/${s.host.username}`} className="flex max-w-full items-center gap-3 hover:text-lilac">
        <HostAvatar host={s.host} size={40} />
        <span className="min-w-0 truncate">
          {s.auto ? "auf" : "mit"} <StaffIcon role={s.host.role} />
          <strong>{s.host.name}</strong>
        </span>
        <span className="flex shrink-0" title={PROVIDER_NAMES[s.provider]}>
          <ProviderLogo provider={s.provider} size={26} />
        </span>
      </Link>
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-1 sm:mt-0">
        {planned && !own && <JoinButton sessionId={s.id} joined={joined} className={big} />}
        <Link href={`/s/${s.id}`} className={`btn ${big} ${planned && !own ? "btn-quiet" : "btn-primary"}`}>
          {planned ? "Mehr dazu" : "Zur Lobby"}
        </Link>
      </div>
    </div>
  );
}
