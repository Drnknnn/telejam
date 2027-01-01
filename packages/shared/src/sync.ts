/**
 * Zustand des gemeinsamen Players. `position` (Sekunden) galt zum Serverzeitpunkt `at` (ms).
 * Liegt `at` in der Zukunft und beginnt der Film von vorn, läuft bis dahin ein Countdown.
 */
export interface Playback {
  started: boolean;
  playing: boolean;
  position: number;
  at: number;
}

export const IDLE: Playback = { started: false, playing: false, position: 0, at: 0 };

export function expectedPosition(playback: Playback, serverNow: number): number {
  if (!playback.playing) return playback.position;
  return playback.position + Math.max(0, serverNow - playback.at) / 1000;
}

/**
 * Einen Countdown gibt es nur zum Start bei 0. Mitten im Film liegt `at` höchstens in der Zukunft,
 * weil die eigene Uhr ein paar Millisekunden nachgeht.
 */
export function countdownMs(playback: Playback, serverNow: number): number {
  return playback.started && playback.playing && playback.position === 0 ? Math.max(0, playback.at - serverNow) : 0;
}

/** Der Host hat angehalten. Vor dem Start und während des Countdowns gilt das nicht. */
export const isPaused = (playback: Playback) => playback.started && !playback.playing;

/** 5025 → 1:23:45 */
export function clockTime(seconds: number): string {
  const part = (n: number) => String(Math.floor(n) % 60).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}:${part(seconds / 60)}:${part(seconds)}`;
}

export type Correction = { type: "none" } | { type: "rate"; rate: number } | { type: "seek"; to: number };

export const SEEK_ABOVE = 2;
/**
 * Diese Toleranz und BEAT_TOLERANCE addieren sich: Zusammen bleiben sie bei 0,2 s,
 * damit die Stimme des Hosts zur Szene passt.
 */
export const NUDGE_ABOVE = 0.1;
export const NUDGE_UNTIL = 0.04;
/** Ab dieser Abweichung gibt der Server die regelmäßige Meldung des Hosts an alle weiter. */
export const BEAT_TOLERANCE = 0.1;
const NUDGE = 0.06;

/** Entscheidet, wie ein laufender Player an die Soll-Position herangeführt wird. */
export function correction(actual: number, expected: number, nudging = false): Correction {
  const drift = expected - actual;
  const size = Math.abs(drift);
  if (size > SEEK_ABOVE) return { type: "seek", to: expected };
  if (size > (nudging ? NUDGE_UNTIL : NUDGE_ABOVE)) return { type: "rate", rate: drift > 0 ? 1 + NUDGE : 1 - NUDGE };
  return { type: "none" };
}

/** Schätzt den Versatz zur Serveruhr. Die Messung mit der kürzesten Laufzeit ist die genaueste. */
export class ServerClock {
  private samples: { offset: number; rtt: number }[] = [];

  add(sentAt: number, serverNow: number, receivedAt: number) {
    const rtt = Math.max(0, receivedAt - sentAt);
    this.samples.push({ offset: serverNow + rtt / 2 - receivedAt, rtt });
    if (this.samples.length > 8) this.samples.shift();
  }

  get offset(): number {
    if (!this.samples.length) return 0;
    return this.samples.reduce((best, s) => (s.rtt < best.rtt ? s : best)).offset;
  }

  now(local = Date.now()): number {
    return local + this.offset;
  }
}
