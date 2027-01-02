import type { PlayerState } from "./protocol";
import { IDLE, correction, countdownMs, expectedPosition, type Playback } from "./sync";

/** Der Teil eines Videoelements, den der Sync braucht. */
export interface SyncMedia {
  readonly paused: boolean;
  readonly ended: boolean;
  readonly seeking: boolean;
  readonly readyState: number;
  readonly currentTime: number;
  playbackRate: number;
  /** Werbung hält den Film gerade auf. Die eigene Stelle sagt dann noch nichts. */
  readonly held?: boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

export interface FilmPlayer<V extends SyncMedia> {
  video(): V | null;
  seek(video: V, seconds: number): void;
}

interface Hooks {
  serverNow(): number;
  report(playing: boolean, position: number, beat: boolean): void;
  onState(state: PlayerState): void;
}

const TICK = 500;
const BEAT = 2000;
/** So lange gelten Ereignisse des Players als Folge unserer eigenen Eingriffe. */
const OWN_ACTION = 900;
const AFTER_SEEK = 2500;
/** So nah am Ziel gilt ein pausierter Film als richtig. */
const HOLD_WITHIN = 0.4;
/** Trifft ein Player die Stelle nach dem Spulen nur ungefähr, bleibt es dabei. Sonst spulten wir endlos. */
const HOLD_ACCEPTED = 1;
/** Ab hier spult der Sync-Knopf, statt nur sanft nachzuziehen. */
const RESYNC_ABOVE = 0.15;

/**
 * Hält einen Player auf der gemeinsamen Stelle.
 * Zuschauer folgen. Der Host folgt nur bis zum ersten Gleichstand und führt dann selbst.
 */
export class SyncController<V extends SyncMedia> {
  private playback: Playback = IDLE;
  private state: PlayerState = "none";
  private bound: V | null = null;
  private leading = false;
  private detached = false;
  private nudging = false;
  private blocked = false;
  private forced = false;
  /** Stelle, zu der im Stand zuletzt gespult wurde */
  private heldAt: number | null = null;
  private ownUntil = 0;
  private settleUntil = 0;
  private lastBeat = 0;
  private startTimer: ReturnType<typeof setTimeout> | undefined;
  private timer: ReturnType<typeof setInterval>;

  constructor(
    private player: FilmPlayer<V>,
    private isHost: boolean,
    private hooks: Hooks,
  ) {
    this.timer = setInterval(() => this.tick(), TICK);
  }

  /** own = Meldung stammt von diesem Player und muss nicht nachvollzogen werden. */
  update(playback: Playback, own = false) {
    const restart = playback.started && countdownMs(playback, this.hooks.serverNow()) > 0;
    this.playback = playback;
    if (own) return;
    this.leading = false;
    if (restart) this.detached = false;
    this.settleUntil = 0;
    this.tick();
  }

  /** Auf Wunsch genau zur Stelle des Hosts, auch wenn der Abstand sonst nicht stören würde. */
  resync() {
    this.forced = true;
    this.heldAt = null;
    this.detached = false;
    this.blocked = false;
    this.leading = false;
    this.settleUntil = 0;
    this.tick();
  }

  destroy() {
    clearInterval(this.timer);
    clearTimeout(this.startTimer);
    if (this.bound) this.bound.playbackRate = 1;
    this.bind(null);
  }

  private set(state: PlayerState) {
    if (this.state === state) return;
    this.state = state;
    this.hooks.onState(state);
  }

  private bind(video: V | null) {
    if (this.bound === video) return;
    for (const type of ["play", "pause", "seeked"] as const) {
      this.bound?.removeEventListener(type, this.onEvent);
      video?.addEventListener(type, this.onEvent);
    }
    this.bound = video;
    this.leading = false;
  }

  private own(action: () => void) {
    this.ownUntil = Date.now() + OWN_ACTION;
    action();
  }

  private onEvent = (event: Event) => {
    const video = this.bound;
    if (!video || Date.now() < this.ownUntil || !this.playback.started) return;
    const now = this.hooks.serverNow();
    if (countdownMs(this.playback, now) > 0) return this.tick();

    if (this.isHost) {
      // Läuft beim Host Werbung, bevor er wieder im Film war, warten alle dort, wo sie gerade sind.
      if (video.held && !this.leading) this.player.seek(video, expectedPosition(this.playback, now));
      // Greift der Host selbst ein, gilt ab sofort sein Player.
      this.leading = true;
      this.hooks.report(!video.paused, video.currentTime, false);
      return;
    }
    // Pausiert oder spult ein Zuschauer selbst, lassen wir ihn, bis er zurück möchte.
    const paused = event.type === "pause" && this.playback.playing && !video.ended;
    const jumped = event.type === "seeked" && Math.abs(video.currentTime - expectedPosition(this.playback, now)) > 3;
    const resumed = event.type === "play" && !this.playback.playing;
    if (paused || jumped || resumed) {
      this.detached = true;
      video.playbackRate = 1;
      this.set("detached");
    }
  };

  private tick() {
    const video = this.player.video();
    this.bind(video);
    if (!video) return this.set("loading");
    if (!this.playback.started) return this.set("ready");
    if (this.detached) return this.set("detached");

    const now = this.hooks.serverNow();
    const wait = countdownMs(this.playback, now);
    if (wait > 0) {
      clearTimeout(this.startTimer);
      this.startTimer = setTimeout(() => this.tick(), wait);
      this.hold(video, this.playback.position);
      return this.set("ready");
    }
    if (this.isHost && this.leading) return this.lead(video);
    this.follow(video, now);
  }

  private hold(video: V, position: number) {
    if (!video.paused) this.own(() => video.pause());
    if (Date.now() < this.settleUntil || video.seeking) return;
    if (this.inPlace(video, position)) return;
    this.heldAt = position;
    this.jump(video, position);
  }

  private inPlace(video: V, position: number) {
    const off = Math.abs(video.currentTime - position);
    return off <= HOLD_WITHIN || (this.heldAt === position && Date.now() >= this.settleUntil && off < HOLD_ACCEPTED);
  }

  private jump(video: V, position: number) {
    this.settleUntil = Date.now() + AFTER_SEEK;
    this.own(() => this.player.seek(video, position));
  }

  private lead(video: V) {
    this.set("synced");
    if (Date.now() - this.lastBeat < BEAT || video.seeking || video.readyState < 3) return;
    this.lastBeat = Date.now();
    this.hooks.report(!video.paused, video.currentTime, true);
  }

  private follow(video: V, now: number) {
    const target = expectedPosition(this.playback, now);
    if (!this.playback.playing) {
      this.hold(video, target);
      this.set("synced");
      this.forced = false;
      if (this.inPlace(video, target)) this.leading = this.isHost;
      return;
    }
    if (video.paused) {
      if (video.ended || this.blocked) return;
      this.own(() => {
        video.play().then(
          () => {
            this.set("synced");
            const target = expectedPosition(this.playback, this.hooks.serverNow());
            if (this.isHost && Math.abs(video.currentTime - target) < 1) this.leading = true;
          },
          (error: DOMException) => {
            if (error.name !== "NotAllowedError") return;
            this.blocked = true;
            this.set("blocked");
          },
        );
      });
      return;
    }
    this.blocked = false;
    this.set("synced");
    if (video.seeking || video.readyState < 3 || Date.now() < this.settleUntil) return;

    const forced = this.forced && Math.abs(target - video.currentTime) > RESYNC_ABOVE;
    this.forced = false;
    if (forced) return this.jump(video, target);

    const step = correction(video.currentTime, target, this.nudging);
    this.nudging = step.type === "rate";
    if (step.type === "seek") return this.jump(video, step.to);
    if (this.isHost) {
      video.playbackRate = 1;
      this.leading = true;
      return;
    }
    video.playbackRate = step.type === "rate" ? step.rate : 1;
  }
}
