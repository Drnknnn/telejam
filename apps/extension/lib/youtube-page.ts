import type { SyncMedia } from "@flickmates/shared";

const POLL = 200;
/** So lange warten Meldungen des Videos, bis klar ist, ob sie schon zur Werbung gehören. */
const SORT_OUT = 150;
/** So lange wechselt YouTube nach der Werbung noch zwischen den Videos. */
const AFTER_AD = 400;
/** Erst danach meldet der Host die Werbung als Pause, vorher zählt alles als Folge unserer eigenen Befehle. */
const REPORT_AFTER = 1000;

/** Nur was der Sync vom echten Videoelement braucht, damit sich das ohne Browser testen lässt. */
export type PageVideo = Omit<SyncMedia, "held">;

/**
 * Das Video auf der Seite von YouTube. Werbung läuft dort im selben Videoelement wie der Film.
 * Wir lassen sie unangetastet: Solange sie läuft, steht der Film für den Sync still, und was inzwischen
 * zu tun wäre, holen wir danach nach. Hat der Host Werbung, warten alle auf ihn.
 */
export class YouTubePageMedia extends EventTarget implements SyncMedia {
  private ad = false;
  private adSeenAt = 0;
  /** Stelle im Film, an der die Werbung begann oder zu der danach gesprungen wird */
  private filmTime = 0;
  private jump = false;
  /** Soll der Film nach der Werbung laufen? */
  private wanted = false;
  /** Zustand der letzten Augenblicke. Kurz vor der Werbung hält YouTube den Film selbst an und leert ihn. */
  private recent: { time: number; playing: boolean }[] = [];
  private askedAt = 0;
  private reported = false;
  private rate = 1;
  private starting: { resolve: () => void; reject: (error: unknown) => void }[] = [];
  private timer: ReturnType<typeof setInterval>;

  constructor(
    private video: PageVideo,
    private adShowing: () => boolean,
    private isHost: () => boolean,
    /** Springt über den Player der Seite */
    private seekTo: (seconds: number) => void,
  ) {
    super();
    for (const type of ["play", "pause", "seeked"]) video.addEventListener(type, this.onVideo);
    this.timer = setInterval(() => this.check(), POLL);
    this.check();
  }

  get paused() {
    return this.inAd() ? !this.wanted || this.reported : this.video.paused;
  }
  get ended() {
    return !this.inAd() && this.video.ended;
  }
  get seeking() {
    return !this.inAd() && this.video.seeking;
  }
  get readyState() {
    return this.inAd() ? 2 : this.video.readyState;
  }
  get currentTime() {
    return this.inAd() ? this.filmTime : this.video.currentTime;
  }
  get held() {
    return this.inAd();
  }
  get playbackRate() {
    return this.rate;
  }
  set playbackRate(rate: number) {
    this.rate = rate;
    if (!this.inAd() && this.video.playbackRate !== rate) this.video.playbackRate = rate;
  }

  play(): Promise<void> {
    this.wanted = true;
    this.recent = [];
    if (!this.inAd()) return this.video.play();
    this.askedAt = Date.now();
    this.reported = false;
    return new Promise((resolve, reject) => {
      this.starting.push({ resolve, reject });
      // Sperrt der Browser den Ton, wartet auch die Werbung auf einen Klick.
      if (this.video.paused) this.video.play().catch((error) => this.finish((s) => s.reject(error)));
    });
  }

  pause() {
    this.wanted = false;
    this.recent = [];
    if (!this.inAd()) this.video.pause();
  }

  seek(seconds: number) {
    if (this.inAd()) {
      this.filmTime = seconds;
      this.jump = true;
    } else this.seekTo(seconds);
  }

  destroy() {
    clearInterval(this.timer);
    for (const type of ["play", "pause", "seeked"]) this.video.removeEventListener(type, this.onVideo);
    this.finish((s) => s.resolve());
  }

  private inAd() {
    if (!this.ad && this.adShowing()) this.check();
    return this.ad;
  }

  check() {
    const now = Date.now();
    if (this.adShowing()) {
      this.adSeenAt = now;
      if (!this.ad) {
        this.ad = true;
        this.askedAt = now;
        this.reported = false;
        this.jump = false;
        const [first] = this.recent;
        if (first) {
          const last = this.recent.at(-1)!;
          this.wanted = first.playing;
          this.filmTime = last.time < 1 ? first.time : last.time;
        }
        this.recent = [];
      }
      if (this.isHost() && this.wanted && !this.reported && now - this.askedAt > REPORT_AFTER) {
        this.reported = true;
        this.emit("pause");
      }
      return;
    }
    if (!this.ad) {
      this.recent.push({ time: this.video.currentTime, playing: !this.video.paused });
      if (this.recent.length > 4) this.recent.shift();
      return;
    }
    if (now - this.adSeenAt < AFTER_AD || this.video.readyState < 2) return;
    this.leaveAd();
  }

  private leaveAd() {
    const { reported } = this;
    this.ad = false;
    this.reported = false;
    // Zuschauer führt der Sync gleich selbst an die Stelle, die jetzt gilt.
    if (this.jump && this.isHost()) this.seekTo(this.filmTime);
    this.jump = false;
    this.video.playbackRate = this.rate;
    if (!this.wanted) {
      if (!this.video.paused) this.video.pause();
      return this.finish((s) => s.resolve());
    }
    const go = this.video.paused ? this.video.play() : Promise.resolve();
    go.then(
      () => {
        this.finish((s) => s.resolve());
        if (reported) this.emit("play");
      },
      (error) => this.finish((s) => s.reject(error)),
    );
  }

  private onVideo = (event: Event) => {
    if (this.inAd()) return;
    const { type } = event;
    setTimeout(() => {
      // Wechselt YouTube gerade zur Werbung, war das keine Absicht des Nutzers.
      if (this.inAd() || (type !== "seeked" && this.video.paused !== (type === "pause"))) return;
      this.emit(type);
    }, SORT_OUT);
  };

  private finish(how: (start: (typeof this.starting)[number]) => void) {
    for (const start of this.starting.splice(0)) how(start);
  }

  private emit(type: string) {
    this.dispatchEvent(new Event(type));
  }
}
