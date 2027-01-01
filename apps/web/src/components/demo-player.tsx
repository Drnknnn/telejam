"use client";

import { useEffect, useRef, useState } from "react";
import { FilmArt } from "./film-art";

/** Niedrigste Abtastrate, die Chrome annimmt. Ein Zweistundenfilm bleibt damit klein. */
const RATE = 3000;

/** Stille in Filmlänge als WAV: ein echtes, spulbares Medium ohne Datei. */
function silence(minutes: number): Blob {
  const minute = new Uint8Array(RATE * 60).fill(128);
  const size = minute.length * minutes;
  const view = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + size, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, size, true);
  return new Blob([view, ...Array<Uint8Array<ArrayBuffer>>(minutes).fill(minute)], { type: "audio/wav" });
}

/** Ersatz für Netflix beim Entwickeln: Das Plugin steuert ihn wie einen echten Player. */
export function DemoPlayer({ film }: { film: { title: string; runtime: number | null; poster: string | null; backdrop: string | null } }) {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string>();
  const [time, setTime] = useState(0);
  const [paused, setPaused] = useState(true);

  useEffect(() => {
    const url = URL.createObjectURL(silence(film.runtime || 100));
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [film.runtime]);

  const seek = (delta: number) => {
    if (video.current) video.current.currentTime += delta;
  };
  return (
    <main className="relative isolate grid h-dvh place-items-center overflow-hidden bg-black text-center">
      <div className="absolute inset-0 -z-10 opacity-45">
        <FilmArt film={film} kind="backdrop" sizes="100vw" showTitle={false} />
      </div>
      <video
        ref={video}
        src={src}
        className="hidden"
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
      />
      <div>
        <p className="text-lg text-white/85">Demo-Player: {film.title}</p>
        <p data-testid="demo-time" className="display text-[16vw] tabular-nums">
          {time >= 3600 && `${Math.floor(time / 3600)}:`}
          {String(Math.floor(time / 60) % 60).padStart(2, "0")}:{String(Math.floor(time % 60)).padStart(2, "0")}
        </p>
        <div className="flex justify-center gap-3">
          <button className="btn btn-quiet" onClick={() => seek(-30)}>
            30 s zurück
          </button>
          <button className="btn btn-primary" onClick={() => (paused ? video.current?.play() : video.current?.pause())}>
            {paused ? "Abspielen" : "Pause"}
          </button>
          <button className="btn btn-quiet" onClick={() => seek(30)}>
            30 s vor
          </button>
        </div>
      </div>
    </main>
  );
}
