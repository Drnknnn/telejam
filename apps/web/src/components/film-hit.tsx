"use client";

import type { Provider } from "@flickmates/shared";
import { Ban, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { availableOn } from "@/lib/offers";
import type { FilmHit } from "@/server/films";
import { FilmArt } from "./film-art";
import { ProviderLogo } from "./provider-logo";

/** Ein Treffer der Filmsuche. Läuft der Film bei keinem eingeschalteten Dienst, ist er sichtbar gesperrt. */
export function FilmHitButton({ hit, active, onPick }: { hit: FilmHit; active: Provider[]; onPick: () => void }) {
  const options = availableOn(hit.offers, active);
  const blocked = options.length === 0;
  return (
    <button type="button" disabled={blocked} onClick={onPick} className="group w-full cursor-pointer text-left disabled:cursor-not-allowed">
      <span className="relative block aspect-2/3 overflow-hidden rounded-lg ring-lilac group-enabled:group-hover:ring-2">
        <span className={`absolute inset-0 ${blocked ? "grayscale" : ""}`}>
          <FilmArt film={{ ...hit, backdrop: null }} kind="poster" sizes="160px" />
        </span>
        {blocked && (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-ink/70 p-2 text-center text-sm leading-tight font-semibold text-white">
            <Ban aria-hidden className="size-8 text-live" />
            Nicht bei
            <Logos providers={active} size={28} />
          </span>
        )}
      </span>
      <span className={`mt-1.5 line-clamp-2 text-sm font-medium ${blocked ? "text-muted" : ""}`}>{hit.title}</span>
      <span className="block text-sm text-muted">{hit.year}</span>
      {hit.offers && !blocked && (
        <span className="mt-1.5 block text-sm text-lilac">
          <Logos providers={options} size={24} />
        </span>
      )}
    </button>
  );
}

function Logos({ providers, size }: { providers: Provider[]; size: number }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {providers.map((p) => (
        <ProviderLogo key={p} provider={p} size={size} />
      ))}
    </span>
  );
}

interface DialogProps {
  /** Der angeklickte Film, null schließt das Popup */
  hit: FilmHit | null;
  active: Provider[];
  onPick: (provider: Provider) => void;
  onClose: () => void;
}

/** Fragt nach dem Dienst, wenn ein Film bei mehreren läuft. */
export function ProviderDialog({ hit, active, onPick, onClose }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (hit) dialog.current?.showModal();
    else dialog.current?.close();
  }, [hit]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="provider-title"
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      onClose={onClose}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-line bg-raised text-text shadow-2xl backdrop:bg-black/70"
    >
      {hit && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <div className="relative aspect-2/3 w-16 shrink-0 overflow-hidden rounded-md">
              <FilmArt film={{ ...hit, backdrop: null }} kind="poster" sizes="64px" showTitle={false} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="provider-title" className="display text-3xl">
                Wo schaut ihr?
              </h2>
              <p className="mt-2 text-sm text-muted">
                {hit.offers ? `„${hit.title}“ läuft bei mehreren Diensten.` : `Zu „${hit.title}“ fehlen Angaben zur Verfügbarkeit.`} Bitte
                wähle einen aus.
              </p>
            </div>
            <button type="button" aria-label="Schließen" onClick={() => dialog.current?.close()} className="-mt-1 -mr-1 cursor-pointer rounded-lg p-2 text-muted hover:bg-line hover:text-text">
              <X className="size-5" />
            </button>
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-3">
            {availableOn(hit.offers, active).map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => onPick(p)}
                  className="grid h-28 w-full cursor-pointer place-items-center rounded-xl border border-line bg-panel font-semibold hover:border-violet hover:bg-violet hover:text-white"
                >
                  <ProviderLogo provider={p} size={64} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </dialog>
  );
}
