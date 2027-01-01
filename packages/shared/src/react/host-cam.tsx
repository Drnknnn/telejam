import { Mic, MicOff, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Live, Member } from "../protocol";
import { Avatar } from "./avatar";
import { HostVolume, type HostSound } from "./host-sound";

interface Props {
  stream: MediaStream | null;
  live: Live;
  host: Member | undefined;
  /** Eigene Vorschau des Hosts: ohne Ton und gespiegelt */
  preview?: boolean;
  /** Fehlt bei der eigenen Vorschau, sonst mit Regler im Bild */
  sound?: HostSound;
  className?: string;
}

export function HostCam({ stream, live, host, preview, sound, className = "" }: Props) {
  const volume = sound?.volume ?? 1;
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);

  const play = () => {
    const el = video.current;
    if (!el?.srcObject && !el?.src) return;
    el.play().then(
      () => setBlocked(false),
      (error: DOMException) => setBlocked(error.name === "NotAllowedError"),
    );
  };

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (stream && live.clip) el.src = live.clip;
    else {
      el.removeAttribute("src");
      el.srcObject = stream;
    }
    play();
    stream?.addEventListener("addtrack", play);
    return () => stream?.removeEventListener("addtrack", play);
  }, [stream, live.video, live.audio, live.clip]);

  useEffect(() => {
    if (video.current) video.current.volume = volume;
  }, [volume, stream]);

  return (
    <div className={`relative grid aspect-video place-items-center overflow-hidden bg-plum ${className}`}>
      <video
        ref={video}
        autoPlay
        loop={Boolean(live.clip)}
        playsInline
        muted={preview || volume === 0}
        className={`absolute inset-0 size-full object-cover ${live.video ? "" : "invisible"} ${preview ? "-scale-x-100" : ""}`}
      />
      {!live.video && host && <Avatar name={host.name} color={host.color} image={host.image} size={72} />}
      <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md bg-ink/75 px-2 py-1 text-xs font-semibold text-text">
        {live.audio ? <Mic aria-label="Mikro an" className="size-3.5" /> : <MicOff aria-label="Mikro aus" className="size-3.5 text-muted" />}
        {host?.name ?? "Host"}
      </span>
      {sound && live.audio && <HostVolume sound={sound} />}
      {blocked && (
        <button
          type="button"
          onClick={play}
          className="absolute inset-0 flex cursor-pointer items-center justify-center gap-2 bg-ink/70 text-sm font-semibold text-white"
        >
          <Volume2 className="size-5" /> Ton einschalten
        </button>
      )}
    </div>
  );
}
