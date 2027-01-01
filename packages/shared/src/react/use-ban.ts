import { useEffect, useState } from "react";
import type { Ban } from "../protocol";

/** Eigene Sperre, solange sie läuft. */
export function useBan(ban: Ban | null) {
  const [, tick] = useState(0);
  const until = ban?.until;
  useEffect(() => {
    if (!until) return;
    // Browser können höchstens rund 24 Tage vorausplanen.
    const timer = setTimeout(() => tick((n) => n + 1), Math.min(Math.max(0, until - Date.now()) + 500, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [until]);
  return ban && (ban.until === null || ban.until > Date.now()) ? ban : null;
}
