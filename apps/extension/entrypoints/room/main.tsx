import "@/lib/style.css";
import { isPaused, Receiver, type PlayerState } from "@flickmates/shared";
import { Chat, FilmLine, GuestAsk, headerTone, HostCam, HostTime, ReactionBar, RoomSign, SidebarHandle, SoundLine, SyncButton, useHostSound } from "@flickmates/shared/react";
import { ChevronRight, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { APP_ORIGIN } from "@/lib/config";
import { useBackground } from "@/lib/use-background";

const YOUTUBE_LOADING = "Der Film ist noch nicht da. Fragt YouTube nach deinem Alter, melde dich dort an";
const STATUS: Record<PlayerState, string> = {
  none: "Kein Film geöffnet",
  loading: "Der Film ist noch nicht da. Melde dich beim Dienst an, falls nötig",
  ready: "Film geladen, gleich geht es los",
  synced: "Synchron mit dem Host",
  detached: "Du schaust gerade allein",
  blocked: "Klick einmal in den Film",
};

function Room() {
  const { state, player, post, send, serverNow, subscribe } = useBackground("room");
  const [open, setOpen] = useState(true);
  const sound = useHostSound();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const room = state?.room;
  const isHost = Boolean(room && room.hostId === state?.you);
  // Der Ton läuft über Discord, wenn es eingeschaltet ist.
  const source = isHost || room?.discord ? null : room?.live.conn;
  const ice = room?.ice;
  const conn = state?.conn;

  useEffect(() => {
    if (!source || !ice || !conn) return;
    const receiver = new Receiver(send, ice);
    setStream(receiver.stream);
    const unsubscribe = subscribe((m) => {
      if (m.type === "rtc.signal") receiver.signal(m.from, m.data).catch(console.error);
    });
    return () => {
      unsubscribe();
      receiver.close();
      setStream(null);
    };
  }, [source, conn, ice, send, subscribe]);

  const toggle = () => {
    setOpen((o) => !o);
    post({ kind: "toggle" });
  };

  // Eine Anfrage zum Mitreden ginge eingeklappt unter.
  const asked = Boolean(room?.guests.some((g) => g.id === state?.you && g.asked));
  const unfold = useRef(toggle);
  unfold.current = () => open || toggle();
  useEffect(() => {
    if (asked) unfold.current();
  }, [asked]);

  const host = room?.members.find((m) => m.isHost);
  const sync = { player, connected: state?.connection === "open", isHost, onSync: () => post({ kind: "resync" }) };
  const paused = Boolean(room && !state?.over && isPaused(room.playback));
  const hears = Boolean(source && room?.live.audio);
  // Eingeklappt bleibt die Kamera im DOM, damit die Stimme des Hosts weiterläuft.
  return (
    <>
      {!open && (
        <SidebarHandle {...sync} player={room && !state?.over ? player : "none"} connected={sync.connected || !room || Boolean(state?.over)} sound={hears ? sound : null} paused={paused} onOpen={toggle} className="h-dvh flex-col" />
      )}
      <div className={open ? "flex h-dvh flex-col bg-panel" : "hidden"}>
        <header className={`flex items-center gap-2 border-b border-line px-3 py-2.5 ${headerTone(paused)}`}>
          {room && !state?.over && <RoomSign playback={room.playback} serverNow={serverNow} player={player} isHost={isHost} />}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-bold">{room?.title ?? "TeleJam"}</h1>
            {room && <FilmLine title={room.filmTitle} paused={paused} isHost={isHost} />}
          </div>
          {room && (
            <span className="flex items-center gap-1 text-xs font-semibold" title="Zuschauer">
              <Users className="size-3.5" /> {room.count.all}
            </span>
          )}
          <button type="button" onClick={toggle} aria-label="Sidebar einklappen" className="cursor-pointer rounded p-1.5 hover:bg-white/10">
            <ChevronRight className="size-4" />
          </button>
        </header>

        {state?.over ? (
          <p className="grid flex-1 place-items-center px-8 text-center text-muted">
            {state.over === "ended" ? "Dieser Jam ist zu Ende. Du kannst den Film allein weiterschauen." : "Dieser Jam ist nicht mehr offen."}
          </p>
        ) : !room || !state?.you ? (
          <p role="status" className="grid flex-1 place-items-center text-sm text-muted">
            Verbinde …
          </p>
        ) : (
          <>
            {source && (
              <div>
                <HostCam stream={stream} live={room.live} host={host} sound={sound} />
              </div>
            )}
            <SoundLine room={room} you={state.you} send={send} />
            <GuestAsk room={room} you={state.you} send={send} origin={APP_ORIGIN} className="border-b" />
            <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs text-muted">
              <span className="flex-1">
                <span role="status" data-testid="sync-status">
                  {!sync.connected ? "Verbindung unterbrochen …" : isHost && player === "synced" ? "Du steuerst den Film für alle" : player === "loading" && room.provider === "youtube" ? YOUTUBE_LOADING : STATUS[player]}
                </span>
                {!isHost && <HostTime playback={room.playback} serverNow={serverNow} prefix={player === "synced" ? " · " : " · Host bei "} />}
              </span>
              {player === "loading" && room.url && (
                <button type="button" onClick={() => post({ kind: "loadFilm" })} className="shrink-0 cursor-pointer rounded-full bg-lilac px-3 py-1.5 font-semibold text-plum hover:bg-lilac-light">
                  Film laden
                </button>
              )}
              <SyncButton {...sync} />
            </div>
            <Chat
              room={room}
              you={state.you}
              card={state.card}
              notice={state.notice}
              send={send}
              disabled={state.connection !== "open"}
              origin={APP_ORIGIN}
            />
            <div className="border-t border-line">
              <ReactionBar ban={room.ban} send={send} disabled={state.connection !== "open"} />
            </div>
          </>
        )}
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Room />);
