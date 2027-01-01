import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SyncController, type Playback, type PlayerState } from "../packages/shared/src";
import { YouTubeMedia, type YouTubeApi } from "../apps/web/src/lib/youtube-media";

/** Nachgebauter YouTube-Player mit den Zwischenzuständen des echten. */
class FakeYouTube implements YouTubeApi {
  state = 5;
  time = 0;
  rate = 1;
  /** Bild steht, obwohl der Player „läuft“ meldet */
  ad = false;
  cued: number[] = [];
  private delay = 0;
  private next = 5;

  tick(ms: number) {
    if (this.delay > 0 && (this.delay -= ms) <= 0) this.state = this.next;
    if (this.state === 1 && !this.ad) this.time += (ms / 1000) * this.rate;
  }
  private go(state: number, delay = 300) {
    this.state = 3;
    this.next = state;
    this.delay = delay;
  }
  getPlayerState = () => this.state;
  getCurrentTime = () => this.time;
  playVideo = () => this.go(1);
  pauseVideo = () => void ((this.state = 2), (this.delay = 0));
  // Wie der echte Player: Nach dem Spulen meldet er kurz „läuft“, auch wenn er pausiert war.
  seekTo = (seconds: number) => {
    this.time = seconds;
    this.go(1);
  };
  cueVideoById = ({ startSeconds }: { startSeconds: number }) => {
    this.cued.push(startSeconds);
    this.time = startSeconds;
    this.state = 5;
  };
  setPlaybackRate = (rate: number) => void (this.rate = rate);
  destroy = () => {};
}

const playing = (position: number, at = Date.now()): Playback => ({ started: true, playing: true, position, at });
const paused = (position: number): Playback => ({ started: true, playing: false, position, at: Date.now() });

function setup(isHost: boolean) {
  const yt = new FakeYouTube();
  const media = new YouTubeMedia(yt, "bB9zAcIEgGc", isHost);
  const reports: { playing: boolean; position: number; beat: boolean }[] = [];
  let state: PlayerState = "none";
  const sync = new SyncController<YouTubeMedia>({ video: () => media, seek: (v, s) => v.seek(s) }, isHost, {
    serverNow: () => Date.now(),
    report: (playing, position, beat) => reports.push({ playing, position, beat }),
    onState: (next) => (state = next),
  });
  const run = async (ms: number) => {
    for (let i = 0; i < ms; i += 50) {
      yt.tick(50);
      await vi.advanceTimersByTimeAsync(50);
    }
  };
  return { yt, media, sync, run, actions: () => reports.filter((r) => !r.beat), reports, state: () => state };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("YouTube in der Lobby", () => {
  it("startet nach dem Countdown und bleibt beim Host", async () => {
    const viewer = setup(false);
    viewer.sync.update(playing(0, Date.now() + 3000));
    await viewer.run(2900);
    expect(viewer.yt.state).toBe(5);
    await viewer.run(8000);
    expect(viewer.state()).toBe("synced");
    expect(Math.abs(viewer.media.currentTime - 7.9)).toBeLessThan(0.35);
  });

  it("steigt mitten im Film an der richtigen Stelle ein", async () => {
    const viewer = setup(false);
    viewer.sync.update(playing(1800));
    await viewer.run(8000);
    expect(viewer.state()).toBe("synced");
    expect(Math.abs(viewer.media.currentTime - 1808)).toBeLessThan(0.5);
  });

  it("legt einen pausierten Film nur bereit, ohne ihn anzuspielen", async () => {
    const viewer = setup(false);
    viewer.sync.update(paused(1800));
    await viewer.run(4000);
    expect(viewer.yt.cued).toEqual([1800]);
    expect(viewer.yt.state).toBe(5);
  });

  it("wertet eigene Befehle nicht als Eingriff des Zuschauers", async () => {
    const viewer = setup(false);
    viewer.sync.update(playing(0));
    await viewer.run(4000);
    viewer.sync.update(paused(600));
    await viewer.run(5000);
    expect(viewer.state()).toBe("synced");
    expect(viewer.yt.state).toBe(2);
    expect(viewer.media.currentTime).toBeCloseTo(600, 0);
  });

  it("lässt Zuschauer los, die selbst pausieren, und holt sie zurück", async () => {
    const viewer = setup(false);
    viewer.sync.update(playing(0));
    await viewer.run(5000);
    viewer.yt.pauseVideo();
    await viewer.run(5000);
    expect(viewer.state()).toBe("detached");
    viewer.sync.resync();
    await viewer.run(6000);
    expect(viewer.state()).toBe("synced");
    expect(Math.abs(viewer.media.currentTime - 16)).toBeLessThan(0.5);
  });

  it("überträgt Pause, Weiter und Spulen des Hosts", async () => {
    const host = setup(true);
    host.sync.update(playing(0));
    await host.run(5000);
    expect(host.actions()).toEqual([]);
    host.yt.pauseVideo();
    await host.run(500);
    expect(host.actions().at(-1)?.playing).toBe(false);
    host.yt.playVideo();
    await host.run(1000);
    expect(host.actions().at(-1)?.playing).toBe(true);
    host.yt.seekTo(900);
    await host.run(1000);
    expect(host.actions().at(-1)).toMatchObject({ playing: true });
    expect(host.actions().at(-1)!.position).toBeGreaterThan(899);
  });

  it("lässt alle warten, solange der Host Werbung hat", async () => {
    const host = setup(true);
    host.sync.update(playing(0));
    await host.run(5000);
    host.yt.ad = true;
    const before = host.reports.length;
    await host.run(15_000);
    expect(host.actions()).toHaveLength(1);
    expect(host.actions()[0]).toMatchObject({ playing: false });
    expect(host.reports.length - before).toBeLessThanOrEqual(2);
    host.yt.ad = false;
    await host.run(1000);
    expect(host.actions().at(-1)?.playing).toBe(true);
  });

  it("holt Zuschauer nach ihrer Werbung wieder heran", async () => {
    const viewer = setup(false);
    viewer.sync.update(playing(0));
    await viewer.run(5000);
    viewer.yt.ad = true;
    await viewer.run(15_000);
    expect(viewer.state()).toBe("synced");
    viewer.yt.ad = false;
    await viewer.run(6000);
    expect(Math.abs(viewer.media.currentTime - 26)).toBeLessThan(0.5);
  });

  it("wartet auf einen Klick, wenn der Browser den Start sperrt", async () => {
    const viewer = setup(false);
    viewer.yt.playVideo = () => {};
    viewer.sync.update(playing(0));
    await vi.advanceTimersByTimeAsync(100);
    viewer.media.block();
    await viewer.run(3000);
    expect(viewer.state()).toBe("blocked");
  });
});
