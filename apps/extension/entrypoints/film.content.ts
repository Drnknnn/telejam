import {
  countdownMs,
  parseFilmLink,
  reduceRoom,
  SyncController,
  type FilmPlayer,
  type PlayerState,
  type RoomState,
  type ServerMessage,
  type SyncMedia,
} from "@flickmates/shared";
import { DEMO, FILM_SITES } from "@/lib/config";
import type { FromBackground, ToBackground } from "@/lib/messages";
import { Overlay } from "@/lib/overlay";
import { filmPlayer, isYouTube, type PagePlayer } from "@/lib/player";

const SIDEBAR = 340;
const HANDLE = 36;

export default defineContentScript({
  matches: [...FILM_SITES, ...DEMO],
  runAt: "document_idle",
  main(ctx) {
    const player = filmPlayer(location.hostname);
    let port: ReturnType<typeof browser.runtime.connect> | undefined;
    let attached: Attachment | null = null;
    let place = "";

    const post = (message: ToBackground) => {
      try {
        port?.postMessage(message);
      } catch {
        // Der Hintergrund startet gerade neu. onDisconnect verbindet wieder.
      }
    };

    const reportPlace = () => {
      if (!port) return;
      const watching = player.watching();
      const next = `${location.href}|${watching}`;
      if (next === place) return;
      place = next;
      post({ kind: "place", url: location.href, watching });
    };

    const connect = () => {
      port = browser.runtime.connect({ name: "film" });
      place = "";
      const current = port;
      current.onMessage.addListener((message: FromBackground) => {
        if (message.kind === "state" && message.attached) {
          attached ??= new Attachment(player, post);
          attached.setState(message.state, message.offset);
        } else if (message.kind === "idle") {
          attached?.destroy();
          attached = null;
        } else attached?.receive(message);
      });
      current.onDisconnect.addListener(() => {
        port = undefined;
        if (ctx.isValid) ctx.setTimeout(start, 500);
      });
      reportPlace();
    };

    /** Auf YouTube schaut man meist ohne TeleJam. Ohne offenen Jam bleibt das Plugin dort deshalb ganz still. */
    const start = async () => {
      if (!isYouTube(location.hostname) || (await browser.storage.local.get("joined")).joined) return port || connect();
      const wait = (changes: Record<string, { newValue?: unknown }>) => {
        if (!changes.joined?.newValue) return;
        browser.storage.local.onChanged.removeListener(wait);
        void start();
      };
      browser.storage.local.onChanged.addListener(wait);
    };

    void start();
    ctx.setInterval(reportPlace, 1000);
    ctx.onInvalidated(() => attached?.destroy());
  },
});

/** Alles, was im Film-Tab sichtbar und aktiv ist, solange man in einer Session sitzt. */
class Attachment {
  private state: RoomState | null = null;
  private offset = 0;
  private controller: SyncController<SyncMedia> | null = null;
  private overlay = new Overlay();
  private frame = document.createElement("iframe");
  private style = document.createElement("style");
  private open = true;
  private playerState: PlayerState = "none";
  private filmId: string | null = null;
  private timer: ReturnType<typeof setInterval>;

  constructor(
    private player: PagePlayer,
    private post: (message: ToBackground) => void,
  ) {
    this.frame.src = browser.runtime.getURL("/room.html");
    this.frame.title = "TeleJam";
    this.frame.allow = "autoplay";
    document.documentElement.append(this.frame, this.style);
    document.documentElement.setAttribute("data-flickmates", "");
    this.layout();
    this.timer = setInterval(() => this.refresh(), 200);
  }

  setState(state: RoomState, offset: number) {
    this.state = state;
    this.offset = offset;
    if (state.over) return this.release();
    if (!state.room) return;
    this.player.setHost(state.room.hostId === state.you);
    this.controller ??= new SyncController<SyncMedia>(this.guarded(), state.room.hostId === state.you, {
      serverNow: () => this.serverNow(),
      report: (playing, position, beat) =>
        this.post({ kind: "send", message: { type: "host.playback", playing, position, at: this.serverNow(), beat } }),
      onState: (next) => this.onPlayer(next),
    });
    this.controller.update(state.room.playback);
  }

  receive(message: FromBackground) {
    if (message.kind === "offset") this.offset = message.offset;
    else if (message.kind === "resync") this.controller?.resync();
    else if (message.kind === "toggle") {
      this.open = !this.open;
      this.layout();
    } else if (message.kind === "message") this.onMessage(message.message);
  }

  destroy() {
    clearInterval(this.timer);
    this.release();
    this.player.destroy();
    this.overlay.destroy();
    this.frame.remove();
    this.style.remove();
    document.documentElement.removeAttribute("data-flickmates");
  }

  private onMessage(message: ServerMessage) {
    if (!this.state) return;
    this.state = reduceRoom(this.state, message);
    if (message.type === "playback") this.controller?.update(message.playback, message.origin === this.state.conn);
    if (message.type === "reaction") this.overlay.react(message.emoji);
    if (message.type === "ended" || message.type === "denied") this.release();
  }

  private release() {
    this.controller?.destroy();
    this.controller = null;
  }

  private serverNow() {
    return Date.now() + this.offset;
  }

  /** Startet der Dienst danach den nächsten Titel, darf der nicht mitgesteuert werden. */
  private guarded(): FilmPlayer<SyncMedia> {
    return {
      seek: this.player.seek,
      video: () => {
        const video = this.player.video();
        if (!video) return null;
        const current = parseFilmLink(location.href)?.contentId ?? null;
        this.filmId ??= current;
        return current === this.filmId ? video : null;
      },
    };
  }

  private onPlayer(next: PlayerState) {
    this.playerState = next;
    this.post({ kind: "player", player: next });
    if (next === "blocked") {
      this.overlay.button("Klicken und mitjammen", () => {
        // Der Klick ist die Erlaubnis, die der Browser für Ton verlangt.
        void this.player.video()?.play();
        this.controller?.resync();
      });
    } else this.overlay.clear("button");
  }

  private refresh() {
    const playback = this.state?.room?.playback;
    if (playback && !this.state?.over && this.playerState !== "blocked")
      this.overlay.count(Math.ceil(countdownMs(playback, this.serverNow()) / 1000));
    this.layout();
  }

  private layout() {
    const width = this.open ? SIDEBAR : HANDLE;
    const css = `position:fixed!important;top:0!important;right:0!important;width:${width}px!important;height:100vh!important;border:0!important;z-index:2147483647!important;color-scheme:dark;background:#121212`;
    if (this.frame.style.cssText.length === 0 || this.frame.dataset.width !== String(width)) {
      this.frame.style.cssText = css;
      this.frame.dataset.width = String(width);
      this.overlay.side(width);
    }
    // transform macht body zum Bezugsrahmen für position:fixed, dadurch rückt auch der Player zur Seite.
    // Klickt jemand auf YouTube ein anderes Video an, soll die Seite dort wieder normal aussehen.
    const other = this.player.css && this.filmId && parseFilmLink(location.href)?.contentId !== this.filmId;
    const page = this.player.watching() && !other
      ? `body{width:calc(100vw - ${width}px)!important;height:100vh!important;min-width:0!important;margin:0!important;overflow:hidden!important;transform:translate(0)!important}${this.player.css}`
      : "";
    if (this.style.textContent !== page) this.style.textContent = page;
  }
}
