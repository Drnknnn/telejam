import { useEffect, useState } from "react";
import { countdownMs, type Playback } from "../sync";

/** Verbleibende Sekunden bis zum Filmstart, 0 wenn kein Countdown läuft. */
export function useCountdown(playback: Playback | undefined, serverNow: () => number): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!playback) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const ms = countdownMs(playback, serverNow());
      setLeft(Math.ceil(ms / 1000));
      if (ms > 0) timer = setTimeout(tick, ms % 1000 || 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [playback, serverNow]);
  return left;
}
