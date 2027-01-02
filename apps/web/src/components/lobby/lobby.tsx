"use client";

import { clockTime, expectedPosition, isPaused, playsInLobby, type Live, type Provider } from "@flickmates/shared";
import { Chat, CountdownJ, GuestAsk, HostCam, ReactionBar, ReactionLayer, Sign, SidebarHandle, SoundLine, useCountdown, useHostSound } from "@flickmates/shared/react";
import { ExternalLink, LogOut, Play, Puzzle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LiveBadge, PrivateTag, Tag } from "../bits";
import { FilmArt } from "../film-art";
import { ProviderLogo } from "../provider-logo";
import { ShareButton } from "../share-button";
import { Clock, When } from "../time";
import { CinemaHeader, CinemaStatus, useFullscreen } from "./cinema";
import { DiscordBox } from "./discord-box";
import { HostPanel } from "./host-panel";
import { Members } from "./members";
import { SoundSetup, type LobbyHost } from "./sound-setup";
import { Intermission } from "./intermission";
import { useBroadcast, useReceiver } from "./use-media";
import { usePlugin } from "./use-plugin";
import { useRoom, type RoomHandle } from "./use-room";
import { useYouTube } from "./use-youtube";

interface Props {
  sessionId: string;
  provider: Provider;
  startsAt: string;
  description: string | null;
  tags: string[];
  isPrivate: boolean;
  film: { id: number | null; title: string; year: number | null; genres: string[]; poster: string | null; backdrop: string | null };
  channel: LobbyHost;
  /** Hinweis, falls der Film im eigenen Land fehlt */
  availability: React.ReactNode;
  /** Name, Follower und Folgen-Knopf, auf dem Server gebaut */
  hostRow: React.ReactNode;
  /** Was im Dauerkino als Nächstes läuft */
  programme?: React.ReactNode;
  /** Ausgewählte Pausenbilder im Dauerkino */
  breaks?: string[];
  /** Link zum Melden, fehlt beim Host selbst */
  report: React.ReactNode;
}

export function Lobby({ sessionId, provider, startsAt, description, tags, isPrivate, film, channel, availability, hostRow, programme, breaks = [], report }: Props) {
  const router = useRouter();
  const handle = useRoom(sessionId);
  const { state, token, send, serverNow } = handle;
  const { room } = state;
  /** Der Film läuft hier auf der Seite, das Plugin hat nichts zu tun. */
  const inLobby = playsInLobby(provider, room?.onYoutube);
  const plugin = usePlugin(inLobby ? undefined : sessionId, token);
  const me = room?.members.find((m) => m.id === state.you);
  const host = room?.members.find((m) => m.isHost);
  const isHost = Boolean(room && room.hostId === state.you);
  const media = useBroadcast(handle, isHost);
  const filmTabOpen = Boolean(room?.filmTab);
  /** Der Ton läuft über Discord, Mikro und Webcam von TeleJam ruhen dann. */
  const discord = room?.discord;
  const setup = useSetup(sessionId);
  const [skipPlugin, setSkipPlugin] = useState(false);
  const stream = useReceiver(handle, Boolean(room) && !isHost && !filmTabOpen && !discord);
  const count = useCountdown(room?.playback, serverNow);
  /** Nur bei Filmen, die hier auf der Seite laufen: „cinema“ füllt mit Film und Sidebar das Fenster, wie das Plugin. */
  const [filmView, setFilmView] = useState<"closed" | "cinema" | "lobby">("closed");
  const youtube = useYouTube(handle, inLobby && filmView !== "closed", isHost);
  const cinema = inLobby && filmView === "cinema" && Boolean(room?.playback.started) && !youtube.broken;
  const showPlayer = inLobby && filmView !== "closed" && Boolean(room?.playback.started) && count === 0;
  const [sidebarWanted, setSidebarWanted] = useState(true);
  const sidebar = !cinema || sidebarWanted || youtube.player === "blocked" || Boolean(room?.guests.some((g) => g.id === state.you && g.asked));
  const sound = useHostSound();
  const root = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(root, cinema);

  const needsPlugin = !inLobby && !plugin.installed && !skipPlugin;
  // Ob das Plugin da ist, zeigt sich erst nach einem Moment. Sonst blitzte der Schritt kurz auf.
  const needsSetup =
    Boolean(discord && (isHost || discord.hostLinked) && !room?.ban && (discord.where === "away" || needsPlugin)) &&
    (inLobby || plugin.checked) &&
    !setup.settled &&
    !filmTabOpen &&
    !cinema;
  const { show: showSetup } = setup;
  useEffect(() => {
    if (needsSetup) showSetup();
  }, [needsSetup, showSetup]);

  // Von selbst öffnet sich der Film nur, wenn man hier auf den Start gewartet hat. Wer später kommt, nimmt den Knopf.
  const waited = useRef(false);
  const started = room?.playback.started;
  const { openFilm } = plugin;
  useEffect(() => {
    if (started === undefined) return;
    if (started && waited.current) openFilm();
    waited.current = !started;
  }, [started, openFilm]);

  // Im Dauerkino wechselt der Film, während man zuschaut. Bild, Titel und Programm kommen vom Server.
  const shown = useRef<string>(undefined);
  const current = room?.auto && room.url;
  useEffect(() => {
    if (!current) return;
    if (shown.current && shown.current !== current) router.refresh();
    shown.current = current;
  }, [current, router]);

  // Ein offenes Teilen-Popup würde sonst unsichtbar die ganze Seite sperren.
  useEffect(() => {
    if (cinema) root.current?.querySelectorAll("dialog").forEach((d) => d.close());
  }, [cinema]);

  if (state.over)
    return (
      <div className="grid min-h-[70dvh] place-items-center px-6 text-center">
        <div>
          <h1 className="display text-7xl">{state.over === "ended" ? "Abspann" : "Lobby geschlossen"}</h1>
          <p className="mt-4 text-lg text-muted">
            {state.over === "ended" ? "Dieser Jam ist zu Ende." : "Dieser Jam ist gerade nicht offen."}
          </p>
          <Link href="/" className="btn btn-primary mt-8">
            Zum Programm
          </Link>
        </div>
      </div>
    );
  if (!room || !state.you)
    return (
      <p role="status" className="grid min-h-[70dvh] place-items-center text-muted">
        Du betrittst die Lobby …
      </p>
    );

  const live: Live = isHost ? { conn: state.conn, audio: media.audio, video: media.video } : room.live;
  const showCam = !discord && (isHost ? media.audio || media.video : Boolean(room.live.conn) && !filmTabOpen);
  const hears = !isHost && showCam && room.live.audio;
  const { playback } = room;
  /** Im Dauerkino ist bis zur nächsten vollen Stunde Pause. Die letzten Sekunden zählt wie überall das j herunter. */
  const breakUntil = room.auto && count > 0 ? new Date(playback.at).toISOString() : null;
  const cam = (className: string) =>
    showCam && <HostCam stream={isHost ? media.preview : stream} live={live} host={host} preview={isHost} sound={isHost ? undefined : sound} className={className} />;

  return (
    <div
      ref={root}
      data-lobby
      data-cinema={cinema || undefined}
      className={cinema ? "fixed inset-0 z-50 flex bg-black portrait:flex-col" : "lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_22rem]"}
    >
      {setup.open && discord && !room.ban && (
        <SoundSetup
          discord={discord}
          sessionId={sessionId}
          isHost={isHost}
          host={channel}
          film={film}
          needsPlugin={needsPlugin}
          onSkipPlugin={() => setSkipPlugin(true)}
          onClose={setup.settle}
        />
      )}
      <div className={cinema ? `min-w-0 landscape:flex-1 ${sidebar ? "portrait:shrink-0" : "portrait:flex-1"}` : "min-w-0 space-y-7 p-4 sm:p-6 lg:overflow-y-auto"}>
        <div
          className={`relative isolate w-full overflow-hidden ${
            cinema
              ? `landscape:h-full ${sidebar ? "portrait:aspect-video" : "portrait:h-full"}`
              : `aspect-video rounded-xl ${inLobby ? "max-h-[78dvh]" : "max-h-[62dvh]"}`
          } ${showPlayer ? "bg-black" : "bg-plum"}`}
        >
          {/* YouTube verlangt freie Sicht auf den Player. Bis zum Start bleibt er unsichtbar, danach liegt nichts darüber. */}
          {inLobby && <div ref={youtube.box} data-testid="youtube" className={`absolute inset-0 ${showPlayer ? "" : "invisible"}`} />}
          {!showPlayer && breakUntil && count > 10 && (
            <Intermission breaks={breaks} film={room.filmTitle} left={count} startsAt={breakUntil} serverNow={serverNow} />
          )}
          {!showPlayer && !(breakUntil && count > 10) && (
            <>
              <FilmArt film={film} kind="backdrop" sizes="70vw" priority showTitle={false} />
              <div className="absolute inset-0 bg-ink/45" />
              <div className="absolute top-4 left-4 flex">
                <ProviderLogo provider={room.provider} size={48} />
              </div>
              {count > 0 ? (
                <div className="absolute inset-0 grid place-items-center" role="timer" aria-label={`Film startet in ${count} Sekunden`}>
                  <CountdownJ count={count} className="h-[min(44vw,21rem)] text-lilac" />
                </div>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
                  <p className="display text-5xl text-white sm:text-7xl">{film.title}</p>
                  {playback.started ? (
                    <FilmClock handle={handle} />
                  ) : (
                    <p className="text-lg text-white/85">
                      <When iso={startsAt} />
                    </p>
                  )}
                </div>
              )}
              {!inLobby && cam("absolute! right-4 bottom-4 w-[30%] min-w-36 max-w-xs rounded-lg shadow-2xl")}
              {!inLobby && <ReactionLayer reactions={state.reactions} />}
            </>
          )}
        </div>

        <div className={cinema ? "hidden" : "space-y-7"}>
          {inLobby && youtube.broken ? (
            <p role="alert" className="rounded-xl bg-panel p-4 text-[#f5d565]">
              Dieses Video lässt sich hier nicht abspielen.{" "}
              {isHost ? "Stell unten auf YouTube um oder füge einen anderen Link ein." : room.auto ? "Vielleicht fehlt es in deinem Land. Danach läuft der nächste Film." : "Der Host kann ein anderes Video wählen."}
            </p>
          ) : (
            showPlayer &&
            (youtube.player === "blocked" || youtube.player === "detached") && (
              <div role="status" className="flex flex-wrap items-center gap-4 rounded-xl bg-panel p-4">
                <p className="min-w-52 flex-1">
                  {youtube.player === "blocked" ? "Dein Browser wartet auf einen Klick, bevor der Film startet." : "Du schaust gerade allein."}
                </p>
                <button type="button" onClick={youtube.resync} className="btn btn-primary">
                  {youtube.player === "blocked" ? <Play className="size-4 fill-current" /> : <Sign name="behind" />}
                  {youtube.player === "blocked" ? "Mitjammen" : "Aufholen"}
                </button>
              </div>
            )
          )}

          {room.onYoutube && !filmTabOpen && room.url && <YoutubeOnly url={room.url} />}
          {availability}

          {isHost && isPrivate && (
            <div className="flex flex-wrap items-center gap-4 rounded-xl bg-panel p-4">
              <p className="min-w-52 flex-1">
                <strong>Privater Jam.</strong> Nur wer den Link hat, findet hierher.
              </p>
              <ShareButton sessionId={sessionId} film={film.title} isPrivate className="btn-primary" />
            </div>
          )}

          {isHost && <HostPanel room={room} startsAt={startsAt} you={me} counting={count > 0} media={media} send={send} broken={youtube.broken} />}

          {!cinema && <GuestAsk room={room} you={state.you} send={send} className="rounded-xl border" />}
          {discord && <DiscordBox room={room} you={state.you} hostName={channel.name} send={send} onSetup={setup.show} />}

          {playback.started && !isHost && !host && !room.auto && (
            <p role="status" className="rounded-xl bg-panel p-4 text-muted">
              {channel.name} ist gerade weg. Bleibt das 15 Minuten so, endet der Jam.
            </p>
          )}

          {playback.started && room.url && !filmTabOpen && !youtube.broken && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {inLobby || plugin.installed ? (
                <button type="button" onClick={inLobby ? () => setFilmView("cinema") : plugin.openFilm} className="btn btn-primary px-6 py-3 text-base">
                  {inLobby ? <Play className="size-5 fill-current" /> : <ExternalLink className="size-5" />} Film öffnen
                </button>
              ) : (
                <a href={room.url} target="_blank" rel="noreferrer" className="btn btn-primary px-6 py-3 text-base">
                  <ExternalLink className="size-5" /> Film öffnen
                </a>
              )}
              {!isHost && filmView === "closed" && (
                <p className="text-muted">
                  {breakUntil ? (
                    <>
                      Gerade ist Pause. Öffne den Film ruhig schon jetzt, dann startet er um <Clock iso={breakUntil} /> Uhr von selbst.
                    </>
                  ) : room.auto
                    ? "Du steigst dort ein, wo der Film für alle gerade läuft."
                    : inLobby || plugin.installed
                    ? "Du steigst genau dort ein, wo der Host gerade ist."
                    : "Ohne Plugin spulst du selbst zur angezeigten Stelle."}
                </p>
              )}
            </div>
          )}

          {!inLobby && plugin.checked && !plugin.installed && (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-violet bg-violet-deep/40 p-4">
              <Puzzle aria-hidden className="size-6 shrink-0 text-lilac" />
              <p className="min-w-52 flex-1">
                <strong>Dir fehlt das Plugin.</strong> Erst damit öffnet sich der Film zum Start von selbst und bleibt synchron.
              </p>
              <Link href="/plugin" target="_blank" className="btn btn-primary">
                Plugin installieren
              </Link>
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="display text-4xl">{room.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {playback.started && !room.auto && <LiveBadge viewers={room.count.all} />}
                {isPrivate && <PrivateTag />}
                {[...film.genres.slice(0, 3), ...tags].map((t) => (
                  <Tag key={t}>{t}</Tag>
                ))}
              </div>
              {description && <p className="mt-3 max-w-2xl whitespace-pre-line text-muted">{description}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {!isPrivate && <ShareButton sessionId={sessionId} film={film.title} isPrivate={false} />}
              <button
                type="button"
                onClick={() => {
                  plugin.leave();
                  router.push("/");
                }}
                className="btn btn-quiet"
              >
                <LogOut className="size-4" /> Lobby verlassen
              </button>
            </div>
          </div>
          {programme}
          {hostRow}
          {report}
          <Members room={room} you={state.you} send={send} usesPlugin={!inLobby} />
        </div>
      </div>

      {!sidebar && (
        <SidebarHandle
          player={youtube.player}
          connected={state.connection === "open"}
          isHost={isHost}
          onSync={youtube.resync}
          sound={hears ? sound : null}
          paused={isPaused(playback)}
          onOpen={() => setSidebarWanted(true)}
          className="shrink-0 landscape:w-9 landscape:flex-col portrait:h-9"
          arrow="portrait:rotate-90"
        />
      )}
      {/* Eingeklappt bleibt die Sidebar im DOM, damit die Stimme des Hosts weiterläuft. */}
      <aside
        className={`min-h-0 flex-col border-line bg-panel ${sidebar ? "flex" : "hidden"} ${
          cinema ? "shrink-0 landscape:w-[21.25rem] portrait:flex-1" : "h-[70dvh] max-lg:border-t lg:h-auto lg:border-l"
        }`}
      >
        {cinema && <CinemaHeader room={room} isHost={isHost} player={youtube.player} serverNow={serverNow} fullscreen={fullscreen} onLobby={() => setFilmView("lobby")} onCollapse={() => setSidebarWanted(false)} />}
        {!cinema && state.connection !== "open" && (
          <p role="status" className="bg-violet-deep px-4 py-2 text-sm">
            Verbindung unterbrochen. Wird wiederhergestellt …
          </p>
        )}
        {cinema && <SoundLine room={room} you={state.you} send={send} />}
        {cinema && <GuestAsk room={room} you={state.you} send={send} className="border-b" />}
        {inLobby && cam("shrink-0")}
        {cinema && (
          <CinemaStatus room={room} serverNow={serverNow} player={youtube.player} connected={state.connection === "open"} you={me} media={media} onResync={youtube.resync} />
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Chat room={room} you={state.you} card={state.card} notice={state.notice} send={send} disabled={state.connection !== "open"} />
          {inLobby && <ReactionLayer reactions={state.reactions} />}
        </div>
        <div className="border-t border-line">
          <ReactionBar ban={room.ban} send={send} disabled={state.connection !== "open"} />
        </div>
      </aside>
    </div>
  );
}

/** YouTube zeigt das Video nur auf der eigenen Seite. Ob es dort läuft, findet man besser vor dem Start heraus. */
function YoutubeOnly({ url }: { url: string }) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl bg-panel p-4">
      <p className="min-w-52 flex-1">
        <strong>Dieser Film läuft direkt auf YouTube.</strong>{" "}
        <span className="text-muted">
          Oft liegt das an einer Altersbeschränkung. Dann musst du dort angemeldet sein und dein Alter bestätigt haben. Am Handy läuft er nicht
          synchron.
        </span>
      </p>
      <a href={url} target="_blank" rel="noreferrer" className="btn btn-quiet">
        <ExternalLink className="size-4" /> Auf YouTube prüfen
      </a>
    </div>
  );
}

/** Das Popup kommt je Jam einmal von selbst. Danach öffnet es nur noch der Knopf. */
function useSetup(sessionId: string) {
  const key = `ton:${sessionId}`;
  const [settled, setSettled] = useState(true);
  const [open, setOpen] = useState(false);
  useEffect(() => setSettled(sessionStorage.getItem(key) !== null), [key]);
  const settle = useCallback(() => {
    sessionStorage.setItem(key, "1");
    setSettled(true);
    setOpen(false);
  }, [key]);
  const show = useCallback(() => setOpen(true), []);
  return { open, settled, show, settle };
}

/** Aktuelle Stelle im Film, auch für alle ohne Plugin zum Hinspulen. */
function FilmClock({ handle: { state, serverNow } }: { handle: RoomHandle }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, []);
  const playback = state.room!.playback;
  return (
    <p data-testid="film-clock" className="text-xl text-white/90 tabular-nums">
      {playback.playing ? "Läuft bei" : "Pause bei"} {clockTime(expectedPosition(playback, serverNow()))}
    </p>
  );
}
