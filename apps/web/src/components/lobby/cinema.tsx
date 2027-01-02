"use client";

import { isPaused, type Member, type PlayerState, type RoomSnapshot } from "@flickmates/shared";
import { FilmLine, headerTone, HostTime, RoomSign, SyncButton, useCountdown } from "@flickmates/shared/react";
import { ChevronRight, LayoutPanelTop, Maximize, Mic, MicOff, Minimize, Play, Users, Video, VideoOff } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode, type RefObject } from "react";
import { Clock } from "../time";
import type { HostMedia } from "./host-panel";

const STATUS: Record<PlayerState, string> = {
  none: "Film wird geladen …",
  loading: "Film wird geladen …",
  ready: "Film geladen, gleich geht es los",
  synced: "Synchron mit dem Host",
  detached: "Du schaust gerade allein",
  blocked: "Dein Browser wartet auf einen Klick",
};

/** Vollbild für Film und Sidebar zusammen. Der Knopf von YouTube würde nur das Video zeigen. */
export function useFullscreen(target: RefObject<HTMLElement | null>, enabled: boolean) {
  const [active, setActive] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported(document.fullscreenEnabled);
    const update = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  useEffect(() => {
    if (!enabled && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [enabled]);

  const toggle = useCallback(() => {
    const change = document.fullscreenElement ? document.exitFullscreen() : target.current?.requestFullscreen();
    change?.catch(() => {});
  }, [target]);
  return { active, supported, toggle };
}

interface HeaderProps {
  room: RoomSnapshot;
  isHost: boolean;
  player: PlayerState;
  serverNow: () => number;
  fullscreen: ReturnType<typeof useFullscreen>;
  onLobby: () => void;
  onCollapse: () => void;
}

/** Kopf der Sidebar, aufgebaut wie im Plugin */
export function CinemaHeader({ room, isHost, player, serverNow, fullscreen, onLobby, onCollapse }: HeaderProps) {
  return (
    <header className={`flex items-center gap-1 border-b border-line py-2.5 pr-2 pl-3 ${headerTone(isPaused(room.playback))}`}>
      <RoomSign playback={room.playback} serverNow={serverNow} player={player} isHost={isHost} />
      <div className="ml-1.5 min-w-0 flex-1">
        <h1 className="truncate text-sm font-bold">{room.title}</h1>
        <FilmLine title={room.filmTitle} paused={isPaused(room.playback)} isHost={isHost} />
      </div>
      <span className="mr-1 flex items-center gap-1 text-xs font-semibold" title="Zuschauer">
        <Users className="size-3.5" /> {room.count.all}
      </span>
      <IconButton label="Zur Lobby" onClick={onLobby}>
        <LayoutPanelTop className="size-4" />
      </IconButton>
      {fullscreen.supported && (
        <IconButton label={fullscreen.active ? "Vollbild beenden" : "Vollbild"} onClick={fullscreen.toggle}>
          {fullscreen.active ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
        </IconButton>
      )}
      <IconButton label="Sidebar einklappen" onClick={onCollapse}>
        <ChevronRight className="size-4 portrait:rotate-90" />
      </IconButton>
    </header>
  );
}

interface StatusProps {
  room: RoomSnapshot;
  serverNow: () => number;
  player: PlayerState;
  connected: boolean;
  you: Member | undefined;
  media: HostMedia;
  onResync: () => void;
}

export function CinemaStatus({ room, serverNow, player, connected, you, media, onResync }: StatusProps) {
  const pause = useCountdown(room.playback, serverNow) > 0 && room.auto;
  return (
    <div className="border-b border-line px-3 py-2 text-xs text-muted">
      <div className="flex items-center gap-2">
        <span className="flex-1">
          <span role="status" data-testid="sync-status">
            {!connected ? "Verbindung unterbrochen …" : pause ? <>Pause, weiter um <Clock iso={new Date(room.playback.at).toISOString()} /> Uhr</> : you?.isHost && player === "synced" ? "Du steuerst den Film für alle" : room.auto && player === "synced" ? "Synchron mit allen" : STATUS[player]}
          </span>
          {!you?.isHost && !pause && <HostTime playback={room.playback} serverNow={serverNow} prefix={player === "synced" ? " · " : room.auto ? " · Film bei " : " · Host bei "} />}
        </span>
        {player === "blocked" ? (
          <button type="button" onClick={onResync} className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-lilac px-3 py-1.5 font-semibold text-plum hover:bg-lilac-light">
            <Play className="size-3.5 fill-current" /> Mitjammen
          </button>
        ) : (
          <SyncButton player={player} connected={connected} isHost={Boolean(you?.isHost)} onSync={onResync} />
        )}
        {you?.isHost && !room.discord && (
          <>
            <IconButton label={media.audio ? "Mikro ausschalten" : "Mikro einschalten"} pressed={media.audio} onClick={() => media.toggle("audio")}>
              {media.audio ? <Mic className="size-4" /> : <MicOff className="size-4" />}
            </IconButton>
            <IconButton label={media.video ? "Webcam ausschalten" : "Webcam einschalten"} pressed={media.video} onClick={() => media.toggle("video")}>
              {media.video ? <Video className="size-4" /> : <VideoOff className="size-4" />}
            </IconButton>
          </>
        )}
      </div>
      {media.error && (
        <p role="alert" className="mt-2 text-[#ff9ca1]">
          {media.error}
        </p>
      )}
    </div>
  );
}

function IconButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="shrink-0 cursor-pointer rounded p-1.5 text-text hover:bg-white/10 aria-pressed:bg-lilac aria-pressed:text-ink"
    >
      {children}
    </button>
  );
}
