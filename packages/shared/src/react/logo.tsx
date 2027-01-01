import { isPaused, type Playback } from "../sync";
import type { PlayerState } from "../protocol";
import { LETTER_J, numberShapes, SIGNS, WORDMARK, type SignName } from "../logo";
import { useCountdown } from "./use-countdown";

function SignShape({ name }: { name: SignName }) {
  const { d, stroke, fill } = SIGNS[name];
  return (
    <path
      d={d}
      fill={fill ? "currentColor" : "none"}
      stroke={stroke ? "currentColor" : "none"}
      strokeWidth={stroke}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}

const NumberShape = ({ n }: { n: number }) => (
  <g fill="currentColor">
    {numberShapes(n).map(({ d, x }, i) => (
      <path key={i} d={d} transform={`translate(${x})`} />
    ))}
  </g>
);

/** Zeichen für den Zustand, in der Größe eines Icons */
export function Sign({ name, className = "size-4" }: { name: SignName; className?: string }) {
  return (
    <svg viewBox="-40 -40 80 80" aria-hidden className={`shrink-0 ${className}`}>
      <SignShape name={name} />
    </svg>
  );
}

/** Schriftzug, die Buchstaben in der Textfarbe */
export function Wordmark({ className = "" }: { className?: string }) {
  const [x, y] = WORDMARK.jot;
  return (
    <svg viewBox={WORDMARK.viewBox} role="img" aria-label="TeleJam" className={className}>
      <path d={WORDMARK.d} fill="none" stroke="currentColor" strokeWidth={WORDMARK.stroke} strokeLinecap="round" strokeLinejoin="round" />
      <g transform={`translate(${x} ${y})`} className="text-lilac">
        <SignShape name="play" />
      </g>
    </svg>
  );
}

/** Der Countdown als großes j, die Zahl hüpft jede Sekunde. */
export function CountdownJ({ count, className = "" }: { count: number; className?: string }) {
  const [x, y, scale] = LETTER_J.jot;
  return (
    <svg viewBox={LETTER_J.viewBox} aria-hidden className={className}>
      <path d={LETTER_J.d} fill="none" stroke="currentColor" strokeWidth={LETTER_J.stroke} strokeLinecap="round" />
      <g transform={`translate(${x} ${y}) scale(${scale})`} className="text-white">
        <g key={count} className="sign-hop">
          <NumberShape n={count} />
        </g>
      </g>
    </svg>
  );
}

interface RoomSignProps {
  playback: Playback;
  serverNow: () => number;
  player: PlayerState;
  isHost: boolean;
}

/** Zeigt im Kopf der Sidebar, was gerade läuft: Lobby, Countdown, Play, Pause oder Aufholen. */
export function RoomSign({ playback, serverNow, player, isHost }: RoomSignProps) {
  const count = useCountdown(playback, serverNow);
  /** Lange Pausen im Dauerkino zählen nicht im Zeichen herunter. */
  const counting = count > 0 && count <= 99;
  const paused = isPaused(playback);
  const name: SignName = !playback.started || count > 99 ? "open" : paused ? "pause" : !isHost && player === "detached" ? "behind" : "play";
  return (
    <svg viewBox="-44 -44 88 88" aria-hidden data-testid="room-sign" data-sign={counting ? "count" : name} className={`size-6 shrink-0 overflow-visible ${name === "pause" ? "text-orchid" : "text-lilac"}`}>
      <g key={counting ? count : name} className="sign-hop">
        {counting ? <NumberShape n={count} /> : <SignShape name={name} />}
      </g>
    </svg>
  );
}
