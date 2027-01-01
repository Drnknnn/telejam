"use client";

import { useEffect, useState } from "react";
import { BREAKS, breakImage, isBreak } from "@/lib/breaks";
import { Clock } from "../time";

const SHOWN = 20_000;

interface Props {
  breaks: string[];
  film: string;
  /** Sekunden bis zum nächsten Film */
  left: number;
  startsAt: string;
  serverNow: () => number;
}

/** Pause im Dauerkino. Alle sehen dasselbe Bild zur selben Zeit. */
export function Intermission({ breaks, film, left, startsAt, serverNow }: Props) {
  const keys = breaks.filter(isBreak);
  const [turn, setTurn] = useState(() => Math.floor(serverNow() / SHOWN));
  useEffect(() => setTurn(Math.floor(serverNow() / SHOWN)), [left, serverNow]);
  const at = keys.length ? turn % keys.length : 0;
  const current = keys[at];
  const minutes = Math.ceil(left / 60);
  return (
    <div data-testid="intermission" className="absolute inset-0 overflow-hidden">
      {keys.map(
        (key, i) =>
          // Das nächste Bild lädt schon im Hintergrund.
          (i === at || i === (at + 1) % keys.length) && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={key}
              src={breakImage(key)}
              alt={i === at ? BREAKS[key].name : ""}
              className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${i === at ? "animate-drift opacity-100" : "opacity-0"}`}
            />
          ),
      )}
      <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/55 via-25% to-transparent to-60%" />
      <p className="absolute top-4 left-4 rounded-full bg-lilac px-4 py-1.5 font-bold text-plum">Pause</p>
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
        {current && <p className="display text-2xl text-balance text-white sm:text-4xl">{BREAKS[current].line}</p>}
        <p className="mt-3 text-white/90 sm:text-lg" role="timer">
          Weiter um{" "}
          <strong className="tabular-nums">
            <Clock iso={startsAt} />
          </strong>{" "}
          mit „{film}“ <span className="whitespace-nowrap text-white/70">· {minutes > 1 ? `noch ${minutes} Minuten` : "gleich geht’s los"}</span>
        </p>
      </div>
    </div>
  );
}
