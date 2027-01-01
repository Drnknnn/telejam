"use client";

import { PROVIDER_NAMES, parseFilmLink, playsInLobby, type ClientMessage, type Member, type RoomSnapshot } from "@flickmates/shared";
import { Mic, MicOff, Pause, Play, Power, Video, VideoOff } from "lucide-react";
import { useState } from "react";

const COUNTDOWN = 15;

export interface HostMedia {
  audio: boolean;
  video: boolean;
  error: string;
  toggle: (kind: "audio" | "video") => void;
}

interface Props {
  room: RoomSnapshot;
  you: Member | undefined;
  counting: boolean;
  media: HostMedia;
  send: (message: ClientMessage) => unknown;
  /** Das Video zum Link lässt sich nicht abspielen */
  broken: boolean;
}

export function HostPanel({ room, you, counting, media, send, broken }: Props) {
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState(false);
  const { playback } = room;
  const inLobby = playsInLobby(room.provider);

  return (
    <section aria-label="Host-Studio" className="rounded-xl bg-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        {!playback.started ? (
          <button
            type="button"
            disabled={!room.url}
            onClick={() => send({ type: "host.start", delay: COUNTDOWN })}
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
          Ohne Plugin führt dein Player nicht. Pause und Weiter gehen dann nur über diese Knöpfe, Spulen gar nicht.
        </p>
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
