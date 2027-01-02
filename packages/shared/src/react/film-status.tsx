import { ChevronLeft, RefreshCw, RefreshCwOff } from "lucide-react";
import { useEffect, useState } from "react";
import type { PlayerState } from "../protocol";
import { clockTime, countdownMs, expectedPosition, type Playback } from "../sync";
import { MuteButton, type HostSound } from "./host-sound";
import { Sign } from "./logo";

/** Hintergrund für den Kopf der Sidebar. Hält der Host an, geht das Violett aus. */
export const headerTone = (paused: boolean) =>
  `transition-colors duration-700 ${paused ? "bg-raised" : "bg-violet-deep"}`;

/** Zweite Zeile im Kopf: der Film oder der Hinweis auf die Pause */
export function FilmLine({ title, paused, isHost }: { title: string; paused: boolean; isHost: boolean }) {
  return (
    <p role="status" data-testid="film-line" className="truncate text-xs text-text/75">
      {paused ? (isHost ? "Pause. Der Film steht bei allen." : "Kurze Pause. Der Film steht bei allen.") : title}
    </p>
  );
}

/** Wo der Film beim Host gerade steht. Vor dem Start leer. */
export function HostTime({ playback, serverNow, prefix }: { playback: Playback; serverNow: () => number; prefix: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!playback.started) return;
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [playback.started]);
  if (!playback.started || countdownMs(playback, serverNow()) > 0) return null;
  return (
    <span data-testid="host-time" className="whitespace-nowrap">
      {prefix}
      <span className="text-text tabular-nums">{clockTime(expectedPosition(playback, serverNow()))}</span>
    </span>
  );
}

interface SyncProps {
  player: PlayerState;
  connected: boolean;
  isHost: boolean;
  onSync: () => void;
  /** Nur das Symbol, für die eingeklappte Sidebar */
  narrow?: boolean;
}

/** Zeigt, ob man synchron ist, und zieht auf Klick genau nach. Der Host führt und braucht ihn nicht. */
export function SyncButton({ player, connected, isHost, onSync, narrow }: SyncProps) {
  const off = !connected || player === "detached" || player === "blocked";
  if (connected && (isHost || (player !== "synced" && !off))) return null;
  const label = !connected ? "Verbindung unterbrochen" : off ? "Aufholen" : "Synchron. Klick gleicht genau an";
  if (connected && off && !narrow)
    return (
      <button type="button" onClick={onSync} className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-lilac px-3 py-1.5 font-semibold text-plum hover:bg-lilac-light">
        <Sign name="behind" className="size-3.5" /> {label}
      </button>
    );
  const Icon = off ? RefreshCwOff : RefreshCw;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!connected}
      onClick={onSync}
      className={`shrink-0 cursor-pointer rounded p-1.5 transition-transform hover:bg-white/10 active:rotate-90 disabled:cursor-default ${off ? "text-[#f5d565]" : "text-lilac"}`}
    >
      <Icon className="size-4" />
    </button>
  );
}

interface HandleProps extends SyncProps {
  /** null = der Host sendet gerade keinen Ton */
  sound: HostSound | null;
  /** Der Host hat angehalten */
  paused: boolean;
  onOpen: () => void;
  className?: string;
  arrow?: string;
}

/** Schmaler Streifen, der von der eingeklappten Sidebar bleibt. */
export function SidebarHandle({ sound, paused, onOpen, className = "", arrow = "", ...sync }: HandleProps) {
  return (
    <div className={`flex items-center gap-1 p-1 transition-colors duration-700 ${paused ? "bg-raised" : "bg-violet-deep"} ${className}`}>
      <SyncButton {...sync} narrow />
      {sound && <MuteButton sound={sound} />}
      <button type="button" onClick={onOpen} aria-label="Sidebar öffnen" title="Sidebar öffnen" className="grid flex-1 cursor-pointer place-items-center self-stretch rounded hover:bg-white/10">
        <ChevronLeft className={`size-5 ${arrow}`} />
      </button>
    </div>
  );
}
