import type { SyncMedia } from "@flickmates/shared";

/** Der Teil der YouTube-IFrame-API, den wir nutzen. */
export interface YouTubeApi {
  getPlayerState(): number;
  getCurrentTime(): number;
  /** 0, solange YouTube die Länge noch nicht kennt */
  getDuration(): number;
  getVideoData(): { video_id?: string; title?: string } | undefined;
  getPlaylist(): string[] | null | undefined;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  cueVideoById(options: { videoId: string; startSeconds: number }): void;
  setPlaybackRate(rate: number): void;
  destroy(): void;
}

/** Fehlernummern des Players für Videos, die nur auf der Seite von YouTube laufen dürfen, etwa wegen einer Altersbeschränkung */
export const onlyOnYoutube = (code: number) => code === 101 || code === 150;

const UNSTARTED = -1;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;
const CUED = 5;

const POLL = 250;
/** So lange meldet YouTube nach einem Befehl noch Zwischenzustände. */
const SETTLE = 1500;
/** Steht das Bild so lange, läuft vermutlich Werbung oder es lädt. */
const STALL = 2500;
const JUMP = 1.5;

/**
 * Lässt den YouTube-Player für den Sync wie ein Videoelement aussehen.
 * Eigene Befehle bleiben still, nur Eingriffe des Nutzers werden als Ereignis gemeldet.
 */
export class YouTubeMedia extends EventTarget implements SyncMedia {
  private stopped = true;
  private stalled = false;
  /** false, solange das Video nur bereitliegt */
  private begun = false;
  /** Startstelle, bis das Video läuft */
  private cuedAt = 0;
  private rate = 1;
  private last = { time: 0, at: Date.now() };
  private movedAt = Date.now();
  private quietUntil = 0;
  private starting: { resolve: () => void; reject: (error: Error) => void }[] = [];
  private timer: ReturnType<typeof setInterval>;

  constructor(
    private yt: YouTubeApi,
    private videoId: string,
    /** Hat der Host Werbung, gilt der Film als pausiert, damit alle auf ihn warten. */
    private isHost: boolean,
  ) {
    super();
    this.timer = setInterval(() => this.check(), POLL);
  }

  get paused() {
    return this.stopped || (this.isHost && this.stalled);
  }

  get ended() {
    return this.yt.getPlayerState() === ENDED;
  }

  get seeking() {
    return this.yt.getPlayerState() === BUFFERING;
  }

  get readyState() {
    return this.stopped || (this.yt.getPlayerState() === PLAYING && !this.stalled) ? 4 : 2;
  }

  get currentTime() {
    return this.begun ? this.yt.getCurrentTime() : this.cuedAt;
  }

  get playbackRate() {
    return this.rate;
  }

  set playbackRate(rate: number) {
    // YouTube kennt nur Schritte von 0,05.
    const next = Math.round(rate * 20) / 20;
    if (next === this.rate) return;
    this.rate = next;
    this.yt.setPlaybackRate(next);
  }

  play(): Promise<void> {
    if (this.stopped) {
      this.stopped = false;
      this.movedAt = Date.now();
      this.settle();
      this.yt.playVideo();
    }
    if (this.yt.getPlayerState() === PLAYING) return Promise.resolve();
    return new Promise((resolve, reject) => this.starting.push({ resolve, reject }));
  }

  pause() {
    this.stopped = true;
    this.stalled = false;
    this.settle();
    this.yt.pauseVideo();
  }

  seek(seconds: number) {
    this.settle();
    this.movedAt = Date.now();
    if (!this.begun) {
      // seekTo würde das Video hier von selbst starten.
      this.cuedAt = seconds;
      if (this.stopped) this.yt.cueVideoById({ videoId: this.videoId, startSeconds: seconds });
    } else this.yt.seekTo(seconds, true);
  }

  /** Der Browser hat den Start verweigert, bis jemand klickt. */
  block() {
    this.stopped = true;
    this.finish((s) => s.reject(new DOMException("Autoplay gesperrt", "NotAllowedError")));
  }

  destroy() {
    clearInterval(this.timer);
    this.finish((s) => s.resolve());
    this.yt.destroy();
  }

  /** Vergleicht den Player mit dem erwarteten Zustand. Läuft regelmäßig und bei jeder Meldung von YouTube. */
  check() {
    const now = Date.now();
    const state = this.yt.getPlayerState();
    if (state === PLAYING) {
      this.begun = true;
      this.finish((s) => s.resolve());
    }
    const time = this.currentTime;
    this.checkStall(state, time, now);

    if (now < this.quietUntil) {
      if (state === BUFFERING) this.quietUntil = Math.max(this.quietUntil, now + 500);
      if (this.stopped && state === PLAYING) this.yt.pauseVideo();
      this.last = { time, at: now };
      return;
    }
    // Beim Laden zeigt YouTube schon die neue Stelle. Der Sprung wird erst gewertet, wenn es weitergeht.
    if (state === BUFFERING || state === CUED || state === UNSTARTED) {
      this.last.at = now;
      return;
    }
    const expected = this.last.time + (this.stopped ? 0 : ((now - this.last.at) / 1000) * this.rate);
    this.last = { time, at: now };

    if (state === PLAYING && this.stopped) {
      this.stopped = false;
      this.movedAt = now;
      this.emit("play");
    } else if ((state === PAUSED || state === ENDED) && !this.stopped) {
      this.stopped = true;
      this.stalled = false;
      this.emit("pause");
    }
    if (Math.abs(time - expected) > JUMP) this.emit("seeked");
  }

  private checkStall(state: number, time: number, now: number) {
    if (this.stopped || state === ENDED || state === PAUSED) return;
    if (state === PLAYING && Math.abs(time - this.last.time) > 0.02) {
      this.movedAt = now;
      if (!this.stalled) return;
      this.stalled = false;
      if (this.isHost) this.emit("play");
    } else if (!this.stalled && now - this.movedAt > STALL) {
      this.stalled = true;
      if (this.isHost) this.emit("pause");
    }
  }

  private settle() {
    this.quietUntil = Date.now() + SETTLE;
  }

  private finish(how: (start: (typeof this.starting)[number]) => void) {
    for (const start of this.starting.splice(0)) how(start);
  }

  private emit(type: "play" | "pause" | "seeked") {
    this.dispatchEvent(new Event(type));
  }
}
