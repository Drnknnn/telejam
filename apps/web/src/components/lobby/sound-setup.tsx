"use client";

import type { DiscordState } from "@flickmates/shared";
import { Avatar } from "@flickmates/shared/react";
import { Check, ExternalLink, Headphones, LoaderCircle, Mic, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DiscordResult } from "../discord-result";
import { FilmArt } from "../film-art";

export interface LobbyHost {
  name: string;
  color: string;
  image: string | null;
}

interface Props {
  discord: DiscordState;
  sessionId: string;
  isHost: boolean;
  host: LobbyHost;
  film: { title: string; backdrop: string | null; poster: string | null };
  needsPlugin: boolean;
  onSkipPlugin: () => void;
  onClose: () => void;
}

/** So lange steht „Du bist drin“, bevor sich das Popup von selbst schließt. */
const CLOSE_AFTER = 2200;

/** Öffnet die Discord-App direkt im Foyer. */
const appLink = (url: string) => url.replace(/^https?:\/\/[^/]+/, "discord://-");

/** Begleitet vom Betreten der Lobby bis in den Discord-Raum. Zeigt immer genau einen nächsten Schritt. */
export function SoundSetup({ discord, sessionId, isHost, host, film, needsPlugin, onSkipPlugin, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const [installing, setInstalling] = useState(false);
  const { linked, where, hostHere, url } = discord;
  const inside = where === "room" && !needsPlugin && linked;
  const close = useRef(onClose);
  close.current = onClose;

  // Direkt nach dem Planen steht erst noch das Teilen-Menü offen.
  useEffect(() => {
    const other = document.querySelector<HTMLDialogElement>("dialog[open]");
    const show = () => {
      dialog.current?.showModal();
      // Sonst läge der Fokus sichtbar auf dem Schließen-Knopf.
      dialog.current?.focus();
    };
    if (!other) return show();
    other.addEventListener("close", show, { once: true });
    return () => other.removeEventListener("close", show);
  }, []);

  useEffect(() => {
    if (!inside) return;
    const timer = setTimeout(() => dialog.current?.close(), CLOSE_AFTER);
    return () => clearTimeout(timer);
  }, [inside]);

  // Ein frisch installiertes Plugin meldet sich erst nach dem Neuladen.
  useEffect(() => {
    if (!installing) return;
    const reload = () => location.reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [installing]);

  const steps: { title: string; done: boolean; text: ReactNode; action: ReactNode }[] = [
    {
      title: "Discord verbinden",
      done: linked,
      text: `Einmalig. ${isHost ? "Darüber hören dich deine Zuschauer" : `Darüber hörst du ${host.name}`}. Du trittst dabei unserem Discord-Server bei.`,
      action: (
        <a href={`/discord/verbinden?next=/s/${sessionId}`} className={MAIN}>
          Discord verbinden
        </a>
      ),
    },
    ...(needsPlugin || installing
      ? [
          {
            title: "Plugin installieren",
            done: false,
            text: "Einmalig. Es öffnet den Film und hält ihn bei allen synchron.",
            action: (
              <>
                <Link href="/plugin" target="_blank" onClick={() => setInstalling(true)} className={MAIN}>
                  Plugin installieren
                </Link>
                <button type="button" onClick={onSkipPlugin} className={SIDE}>
                  Ohne Plugin weiter
                </button>
              </>
            ),
          },
        ]
      : []),
    {
      title: "Ins Foyer gehen",
      done: where === "room",
      text:
        where === "waiting"
          ? "Du bist in Discord. Unser Bot verschiebt dich gleich in den Raum."
          : opened
            ? "Klick in Discord beim Foyer auf „Sprachkanal beitreten“. Unser Bot verschiebt dich dann in den Raum."
            : "Öffne Discord und geh in den Sprachkanal „Foyer“. Unser Bot verschiebt dich von dort in den Raum zum Jam.",
      action:
        where === "waiting" ? (
          <p className={`${MAIN} cursor-default! bg-raised! text-text!`}>
            <LoaderCircle aria-hidden className="size-5 animate-spin" /> Einen Moment …
          </p>
        ) : (
          <>
            <a href={appLink(url)} onClick={() => setOpened(true)} className={MAIN}>
              <ExternalLink aria-hidden className="size-5" /> Discord öffnen
            </a>
            <a href={url} target="_blank" rel="noreferrer" onClick={() => setOpened(true)} className={SIDE}>
              Keine App? Im Browser öffnen
            </a>
          </>
        ),
    },
  ];
  const current = steps.findIndex((s) => !s.done);
  /** Alles erledigt, nur der Host fehlt noch. */
  const early = !isHost && !needsPlugin && linked && where === "waiting" && !hostHere;

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="sound-title"
      onClose={onClose}
      className="m-auto w-[min(27rem,calc(100vw-2rem))] overflow-hidden rounded-3xl border border-line bg-panel outline-none text-text shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="relative isolate h-36">
        <FilmArt film={film} kind="backdrop" sizes="27rem" showTitle={false} />
        <div className="absolute inset-0 bg-linear-to-t from-panel via-panel/50 to-panel/10" />
        <button
          type="button"
          aria-label="Später"
          onClick={() => dialog.current?.close()}
          className="absolute top-3 right-3 cursor-pointer rounded-full bg-ink/60 p-2 text-white hover:bg-ink"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="relative -mt-12 px-6 pb-6 sm:px-7 sm:pb-7">
        <span className={`inline-block rounded-full ring-4 ${inside ? "ring-lilac ring-offset-4 ring-offset-panel" : "ring-panel"}`}>
          <Avatar name={host.name} color={host.color} image={host.image} size={72} />
        </span>
        {inside ? (
          <div role="status" className="pt-3 pb-2">
            <h2 id="sound-title" className="display flex items-center gap-2.5 text-3xl">
              {isHost ? "Dein Raum ist offen" : "Du bist drin"}
              <span className="grid size-7 place-items-center rounded-full bg-lilac text-plum">
                <Check aria-hidden className="size-4.5" strokeWidth={3} />
              </span>
            </h2>
            <p className="mt-2 flex items-center gap-2 text-muted">
              {isHost ? <Mic aria-hidden className="size-4" /> : <Headphones aria-hidden className="size-4" />}
              {isHost ? "Alle im Raum hören dich." : hostHere ? `Du hörst ${host.name}.` : `${host.name} ist gerade nicht im Discord-Raum.`}
            </p>
          </div>
        ) : early ? (
          <div role="status" className="pt-3">
            <h2 id="sound-title" className="display text-3xl">
              Du bist startklar
            </h2>
            <p className="mt-2 text-muted">{host.name} ist noch nicht da. Sobald der Raum öffnet, verschiebt dich unser Bot automatisch.</p>
            <button type="button" onClick={() => dialog.current?.close()} className={MAIN}>
              In die Lobby
            </button>
          </div>
        ) : (
          <>
            <h2 id="sound-title" className="display pt-3 text-3xl">
              {isHost ? "Damit dich alle hören" : `${host.name} live hören`}
            </h2>
            <p className="mt-1 truncate text-muted">{film.title}</p>
            <DiscordResult />
            <ol className="mt-5 space-y-1">
              {steps.map((step, i) => (
                <li key={step.title} aria-current={i === current ? "step" : undefined} className={`rounded-2xl p-3.5 ${i === current ? "bg-night" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span
                      className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${
                        step.done ? "bg-lilac text-plum" : i === current ? "border-2 border-lilac text-lilac" : "border-2 border-line text-muted"
                      }`}
                    >
                      {step.done ? <Check aria-label="Erledigt" className="size-4" strokeWidth={3} /> : i + 1}
                    </span>
                    <strong className={i === current ? "" : "font-semibold text-muted"}>{step.title}</strong>
                  </div>
                  {i === current && (
                    <div className="mt-2">
                      <p role="status" className="text-sm text-muted">
                        {step.text}
                      </p>
                      {step.action}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </dialog>
  );
}

const MAIN = "btn btn-primary mt-4 w-full py-3 text-base";
const SIDE = "mt-3 block w-full cursor-pointer text-center text-sm text-muted hover:text-text hover:underline";
