import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { YouTubePageMedia } from "../apps/extension/lib/youtube-page";
import { SyncController, expectedPosition, playsInLobby, type Playback, type PlayerState } from "../packages/shared/src";

/** Die Seite von YouTube: Werbung und Film teilen sich ein Videoelement. */
class FakePage extends EventTarget {
  ended = false;
  seeking = false;
  readyState = 4;
  playbackRate = 1;
  paused = true;
  ad = 0;
  /** Werbung, die erst beim ersten Abspielen kommt */
  preroll = 0;
  skipped = false;
  ratesInAd: number[] = [];
  private film = 0;
  private adTime = 0;

  get currentTime() {
    return this.ad ? this.adTime : this.film;
  }
  set currentTime(seconds: number) {
    if (this.ad) this.skipped = true;
    else this.film = seconds;
    this.dispatchEvent(new Event("seeked"));
  }
  play = async () => {
    if (this.preroll) [this.ad, this.preroll, this.adTime] = [this.preroll, 0, 0];
    if (!this.paused) return;
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  };
  pause = () => {
    if (this.ad) this.skipped = true;
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  };
  /** Mitten im Film hält YouTube kurz an, bevor die Werbung kommt. */
  midroll(ms: number) {
    this.pause();
    [this.ad, this.adTime] = [ms, 0];
    void this.play();
  }
  tick(ms: number) {
    if (this.paused) return;
    if (!this.ad) return void (this.film += (ms / 1000) * this.playbackRate);
    this.ratesInAd.push(this.playbackRate);
    this.adTime += ms / 1000;
    this.ad = Math.max(0, this.ad - ms);
  }
}

const playing = (position: number): Playback => ({ started: true, playing: true, position, at: Date.now() });

function setup(isHost: boolean) {
  const page = new FakePage();
  const media = new YouTubePageMedia(page, () => page.ad > 0, () => isHost, (s) => void (page.currentTime = s));
  const actions: { playing: boolean; position: number }[] = [];
  let state: PlayerState = "none";
  const sync = new SyncController<YouTubePageMedia>({ video: () => media, seek: (v, s) => v.seek(s) }, isHost, {
    serverNow: () => Date.now(),
    report: (playing, position, beat) => beat || actions.push({ playing, position }),
    onState: (next) => (state = next),
  });
  const run = async (ms: number) => {
    for (let i = 0; i < ms; i += 50) {
      page.tick(50);
      await vi.advanceTimersByTimeAsync(50);
    }
  };
  return { page, sync, run, actions, state: () => state };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("nur freigegebene YouTube-Videos laufen in der Lobby", () => {
  expect(playsInLobby("youtube")).toBe(true);
  expect(playsInLobby("youtube", true)).toBe(false);
  expect(playsInLobby("netflix")).toBe(false);
});

describe("Zuschauer auf YouTube", () => {
  it("folgt dem Host und darf selbst pausieren", async () => {
    const { page, sync, run, state } = setup(false);
    const playback = playing(100);
    sync.update(playback);
    await run(6000);
    expect(Math.abs(page.currentTime - expectedPosition(playback, Date.now()))).toBeLessThan(0.15);
    expect(state()).toBe("synced");
    page.pause();
    await run(500);
    expect(state()).toBe("detached");
  });

  for (const when of ["davor", "mittendrin"] as const)
    it(`sieht Werbung ${when} zu Ende und holt dann auf`, async () => {
      const { page, sync, run, state } = setup(false);
      if (when === "davor") page.preroll = 15_000;
      const playback = playing(100);
      sync.update(playback);
      if (when === "mittendrin") {
        await run(5000);
        page.midroll(15_000);
      }
      await run(10_000);
      expect(page.ad).toBeGreaterThan(0);
      await run(14_000);
      expect(page.skipped).toBe(false);
      expect(new Set(page.ratesInAd)).toEqual(new Set([1]));
      expect(state()).toBe("synced");
      expect(page.paused).toBe(false);
      expect(Math.abs(page.currentTime - expectedPosition(playback, Date.now()))).toBeLessThan(0.15);
    });

  it("bleibt nach der Werbung stehen, wenn der Host inzwischen pausiert hat", async () => {
    const { page, sync, run, state } = setup(false);
    sync.update(playing(100));
    await run(5000);
    page.midroll(10_000);
    await run(3000);
    sync.update({ started: true, playing: false, position: 107, at: Date.now() });
    await run(14_000);
    expect(page.skipped).toBe(false);
    expect(page.paused).toBe(true);
    expect(page.currentTime).toBeCloseTo(107, 0);
    expect(state()).toBe("synced");
  });
});

describe("Host auf YouTube", () => {
  it("lässt alle warten, solange bei ihm Werbung läuft", async () => {
    const { page, sync, run, actions } = setup(true);
    sync.update(playing(0));
    await run(5000);
    page.midroll(10_000);
    await run(3000);
    expect(actions).toEqual([{ playing: false, position: expect.closeTo(5, 0) }]);
    await run(9000);
    expect(actions).toHaveLength(2);
    expect(actions[1]).toEqual({ playing: true, position: expect.closeTo(5, 0) });
  });

  it("wirft niemanden an den Anfang, wenn er mitten im Jam mit Werbung zurückkommt", async () => {
    const { page, sync, run, actions } = setup(true);
    page.preroll = 10_000;
    sync.update(playing(1800));
    await run(13_000);
    expect(page.skipped).toBe(false);
    expect(actions.length).toBeGreaterThan(1);
    for (const { position } of actions) expect(position).toBeGreaterThan(1799);
    expect(actions.at(-1)!.playing).toBe(true);
    expect(page.currentTime).toBeLessThan(1815);
  });

  it("meldet seine eigene Pause", async () => {
    const { page, sync, run, actions } = setup(true);
    sync.update(playing(0));
    await run(4000);
    page.pause();
    await run(500);
    expect(actions).toEqual([{ playing: false, position: expect.closeTo(4, 0) }]);
  });
});
