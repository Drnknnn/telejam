"use client";

import { PROVIDER_NAMES, parseFilmLink, playsInLobby, type ClientMessage, type Member, type RoomSnapshot } from "@flickmates/shared";
import { Mic, MicOff, Pause, Play, Power, Video, VideoOff } from "lucide-react";
import { useRef, useState } from "react";
import { Clock } from "../time";

const COUNTDOWN = 15;
/** So kurz vor der geplanten Zeit startet der Film ohne Rückfrage. */
const EARLY = 60_000;

export interface HostMedia {
  audio: boolean;
  video: boolean;
  error: string;
  toggle: (kind: "audio" | "video") => void;
}

interface Props {
  room: RoomSnapshot;
  /** Geplanter Beginn */
  startsAt: string;
  you: Member | undefined;
  counting: boolean;
  media: HostMedia;
  send: (message: ClientMessage) => unknown;
  /** Das Video zum Link lässt sich nicht abspielen */
  broken: boolean;
}

export function HostPanel({ room, startsAt, you, counting, media, send, broken }: Props) {
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState(false);
  const early = useRef<HTMLDialogElement>(null);
  /** Minuten bis zum geplanten Beginn, als der Host zu früh auf „Film starten“ geklickt hat */
  const [left, setLeft] = useState(0);
  const { playback } = room;
  const inLobby = playsInLobby(room.provider, room.onYoutube);

  const start = () => send({ type: "host.start", delay: COUNTDOWN });

  function ask() {
    const ahead = Date.parse(startsAt) - Date.now();
    if (ahead <= EARLY) return start();
    setLeft(Math.round(ahead / 60_000));
    early.current?.showModal();
  }

  return (
    <section aria-label="Host-Studio" className="rounded-xl bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        {!playback.started ? (
          <button
            type="button"
            disabled={!room.url}
            onClick={ask}
            className="btn btn-primary px-6 py-3 text-base"
          >
            <Play className="size-5 fill-current" /> Film starten
          </button>
        ) : (
          <button
            type="button"
            disabled={counting}
            onClick={() => send({ type: "host.control", playing: !playback.playing })}
            className="btn btn-primary px-6 py-3 text-base"
          >
            {playback.playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
            {playback.playing ? "Für alle pausieren" : "Für alle weiter"}
          </button>
        )}
        {!room.discord && (
          <>
            <button type="button" aria-pressed={media.audio} onClick={() => media.toggle("audio")} className="btn btn-quiet py-3 aria-pressed:bg-lilac aria-pressed:text-ink">
              {media.audio ? <Mic className="size-5" /> : <MicOff className="size-5" />} {media.audio ? "Mikro an" : "Mikro aus"}
            </button>
            <button type="button" aria-pressed={media.video} onClick={() => media.toggle("video")} className="btn btn-quiet py-3 aria-pressed:bg-lilac aria-pressed:text-ink">
              {media.video ? <Video className="size-5" /> : <VideoOff className="size-5" />} {media.video ? "Webcam an" : "Webcam aus"}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => confirm("Jam für alle beenden?") && send({ type: "host.end" })}
          className="btn btn-quiet py-3 text-[#ff9ca1] sm:ml-auto"
        >
          <Power className="size-5" /> Beenden
        </button>
      </div>
      <dialog
        ref={early}
        aria-labelledby="early-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[min(27rem,calc(100vw-2rem))] rounded-2xl border border-line bg-raised text-text shadow-2xl backdrop:bg-black/70"
      >
        <div className="p-6">
          <h2 id="early-title" className="display text-3xl">
            Schon jetzt starten?
          </h2>
          <p className="mt-3 text-muted">
            Dein Jam ist für <Clock iso={startsAt} /> Uhr geplant, also erst in {left === 1 ? "einer Minute" : `${left} Minuten`}. Startest du
            jetzt, geht der Film bei allen in der Lobby auf. Wer pünktlich kommt, verpasst den Anfang.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
            <button type="button" onClick={() => early.current?.close()} className="btn btn-primary flex-1 py-3">
              Noch warten
            </button>
            <button
              type="button"
              onClick={() => {
                early.current?.close();
                start();
              }}
              className="btn btn-quiet flex-1 py-3"
            >
              Jetzt starten
            </button>
          </div>
        </div>
      </dialog>
      {room.discord && room.discord.where !== "room" && !playback.started && (
        <p className="mt-3 text-sm text-[#f5d565]">Dich hört noch niemand. Starten kannst du trotzdem.</p>
      )}
      {media.error && (
        <p role="alert" className="mt-3 text-sm text-[#ff9ca1]">
          {media.error}
        </p>
      )}
      {media.audio && !playback.started && (
        <p className="mt-3 text-sm text-muted">Setz am besten Kopfhörer auf, damit dein Mikro den Film nicht mit überträgt.</p>
      )}
      {!inLobby && !you?.plugin && (
        <p className="mt-3 text-sm text-[#f5d565]">
          Ohne Plugin kannst du den Film nur mit diesen Knöpfen anhalten und fortsetzen. Spulen geht dann nicht.
        </p>
      )}
      {broken && room.url && (
        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4">
          <p className="min-w-52 flex-1">
            <strong>Direkt auf YouTube schauen</strong>
            <span className="mt-1 block text-sm text-muted">
              Manche Videos laufen nur dort, zum Beispiel wegen einer Altersbeschränkung. Alle brauchen dafür das Plugin.
            </span>
          </p>
          <button type="button" onClick={() => send({ type: "host.content", url: room.url!, onYoutube: true })} className="btn btn-primary">
            Auf YouTube umstellen
          </button>
        </div>
      )}
      {(!room.url || broken) && (
        <form
          method="post"
          className="mt-4 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            const valid = parseFilmLink(link)?.provider === room.provider;
            setLinkError(!valid);
            if (valid) send({ type: "host.content", url: link });
          }}
        >
          <label htmlFor="film-link" className="font-semibold">
            {broken ? "Anderer Link zum Film" : "Der Link zum Film fehlt noch"}
          </label>
          <p className="mt-1 text-sm text-muted">
            {inLobby
              ? "Kopiere ihn bei YouTube und füge ihn hier ein."
              : `Öffne den Film bei ${PROVIDER_NAMES[room.provider]}. Mit Plugin wird der Link automatisch übernommen, sonst füge ihn hier ein.`}
          </p>
          <div className="mt-3 flex gap-2">
            <input id="film-link" type="url" required value={link} onChange={(e) => setLink(e.target.value)} aria-invalid={linkError} className="field text-sm aria-invalid:border-live" />
            <button className="btn btn-quiet">Übernehmen</button>
          </div>
          {linkError && <p className="mt-2 text-sm text-[#ff9ca1]">Das ist kein Film-Link von {PROVIDER_NAMES[room.provider]}.</p>}
        </form>
      )}
    </section>
  );
}
