import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepQuiet } from "../apps/extension/lib/quiet";
import { SyncController, clockTime, expectedPosition, isPaused, type Playback, type PlayerState, type SyncMedia } from "../packages/shared/src";

/** Videoelement, das beim Spulen um einen festen Betrag danebenliegen kann */
class FakeVideo extends EventTarget implements SyncMedia {
  paused = true;
  ended = false;
  seeking = false;
  readyState = 4;
  currentTime = 0;
  playbackRate = 1;
  miss = 0;
  seeks: number[] = [];
  play = async () => void (this.paused = false);
  pause = () => void (this.paused = true);
}

function setup(isHost = false) {
  const video = new FakeVideo();
  let state: PlayerState = "none";
  const seek = (v: FakeVideo, seconds: number) => {
    v.seeks.push(seconds);
    v.currentTime = seconds + v.miss;
  };
  const sync = new SyncController<FakeVideo>({ video: () => video, seek }, isHost, {
    serverNow: () => Date.now(),
    report: () => {},
    onState: (next) => (state = next),
  });
  const run = async (ms: number) => {
    for (let i = 0; i < ms; i += 50) {
      if (!video.paused) video.currentTime += 0.05 * video.playbackRate;
      await vi.advanceTimersByTimeAsync(50);
    }
  };
  return { video, sync, run, state: () => state };
}
const at = (position: number, playing = true): Playback => ({ started: true, playing, position, at: Date.now() });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("Sync-Knopf", () => {
  it("zieht auch dann genau nach, wenn der Abstand sonst nicht stört", async () => {
    const { video, sync, run, state } = setup();
    const playback = at(100);
    sync.update(playback);
    await run(5000);
    video.currentTime -= 0.25;
    const before = video.seeks.length;
    await run(1000);
    expect(video.seeks).toHaveLength(before);
    expect(state()).toBe("synced");
    sync.resync();
    expect(video.seeks).toHaveLength(before + 1);
    expect(Math.abs(video.currentTime - expectedPosition(playback, Date.now()))).toBeLessThan(0.05);
    await run(5000);
    expect(video.seeks).toHaveLength(before + 1);
  });

  it("spult nicht, wenn schon alles genau stimmt", async () => {
    const { video, sync, run } = setup();
    sync.update(at(100));
    await run(5000);
    const before = video.seeks.length;
    sync.resync();
    await run(1000);
    expect(video.seeks).toHaveLength(before);
  });

  it("holt nach eigener Pause zurück", async () => {
    const { video, sync, run, state } = setup();
    const playback = at(100);
    sync.update(playback);
    await run(5000);
    video.pause();
    video.dispatchEvent(new Event("pause"));
    expect(state()).toBe("detached");
    await run(10_000);
    sync.resync();
    await run(3000);
    expect(state()).toBe("synced");
    expect(Math.abs(video.currentTime - expectedPosition(playback, Date.now()))).toBeLessThan(0.1);
  });
});

describe("Meldung des Hosts bei leicht nachgehender Uhr", () => {
  /** Der Server stempelt mit seiner Zeit. Geht die eigene Uhr nach, liegt das kurz in der Zukunft. */
  const early = (position: number): Playback => ({ ...at(position), at: Date.now() + 5 });

  it("zieht sanft nach, statt anzuhalten und zu spulen", async () => {
    const { video, sync, run } = setup();
    sync.update(at(100));
    await run(5000);
    const before = video.seeks.length;
    sync.update(early(video.currentTime - 0.6));
    expect(video.paused).toBe(false);
    await run(500);
    expect(video.playbackRate).toBeLessThan(1);
    await run(12_000);
    expect(video.seeks).toHaveLength(before);
    expect(video.playbackRate).toBe(1);
  });

  it("holt niemanden zurück, der selbst pausiert hat", async () => {
    const { video, sync, run, state } = setup();
    sync.update(at(100));
    await run(5000);
    video.pause();
    video.dispatchEvent(new Event("pause"));
    sync.update(early(104));
    await run(1000);
    expect(state()).toBe("detached");
    expect(video.paused).toBe(true);
  });
});

describe("Pausierter Film", () => {
  it("spult nicht endlos, wenn der Player die Stelle nur ungefähr trifft", async () => {
    const { video, sync, run } = setup();
    video.miss = 0.6;
    sync.update(at(100, false));
    await run(20_000);
    expect(video.seeks).toEqual([100]);
    sync.update(at(200, false));
    await run(20_000);
    expect(video.seeks).toEqual([100, 200]);
  });

  it("versucht es weiter, wenn die Stelle deutlich falsch ist", async () => {
    const { video, sync, run } = setup();
    video.miss = 5;
    sync.update(at(100, false));
    await run(10_000);
    expect(video.seeks.length).toBeGreaterThan(2);
  });
});

describe("Ruhe für die Bedienung von Netflix", () => {
  function page(active = true) {
    const target = new EventTarget();
    keepQuiet(target, () => active);
    const seen: string[] = [];
    for (const type of ["mousemove", "pointermove", "ratechange"]) target.addEventListener(type, () => seen.push(type));
    const move = (type: string, x: number, buttons = 0) =>
      target.dispatchEvent(Object.assign(new Event(type), { screenX: x, screenY: 5, buttons }));
    const rate = (playbackRate: number) => {
      const event = new Event("ratechange");
      Object.defineProperty(event, "target", { value: { playbackRate } });
      target.dispatchEvent(event);
    };
    return { seen, move, rate };
  }

  it("verschluckt nur Mausmeldungen ohne Bewegung", () => {
    const { seen, move } = page();
    move("pointermove", 1);
    move("mousemove", 1);
    move("mousemove", 1);
    move("pointermove", 1);
    move("mousemove", 2);
    move("mousemove", 2, 1);
    expect(seen).toEqual(["pointermove", "mousemove", "mousemove", "mousemove"]);
  });

  it("verschluckt nur unsere kleinen Tempowechsel", () => {
    const { seen, rate } = page();
    rate(1.06);
    rate(1);
    rate(0.94);
    rate(1);
    expect(seen).toEqual([]);
    rate(1.5);
    rate(1);
    expect(seen).toHaveLength(2);
  });

  it("hält sich ohne Session heraus", () => {
    const { seen, move, rate } = page(false);
    move("mousemove", 1);
    move("mousemove", 1);
    rate(1.06);
    expect(seen).toHaveLength(3);
  });
});

it("kennt eine Pause erst, wenn der Film schon lief", () => {
  expect(isPaused({ started: false, playing: false, position: 0, at: 0 })).toBe(false);
  expect(isPaused(at(0))).toBe(false);
  expect(isPaused(at(50, false))).toBe(true);
});

it("schreibt die Filmstelle als Uhrzeit", () => {
  expect([0, 65.9, 5025, 36_000].map(clockTime)).toEqual(["0:00:00", "0:01:05", "1:23:45", "10:00:00"]);
});
