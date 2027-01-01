export type SessionStatus = "planned" | "open" | "live" | "ended";

const MINUTE = 60_000;
export const LOBBY_OPENS_BEFORE = 30 * MINUTE;
/** Kommt der Host nicht, verfällt ein Jam so lange nach der Startzeit. Solange er da ist, darf er sich Zeit lassen. */
export const NO_SHOW_AFTER = 30 * MINUTE;
/** Ist der Host mitten im Jam so lange weg, endet der Jam. */
export const HOST_GONE_AFTER = 15 * MINUTE;
export const MAX_LENGTH = 480 * MINUTE;

interface Times {
  startsAt: Date;
  startedAt: Date | null;
  endedAt: Date | null;
  /** Zuletzt vor dem Start in der Lobby gesehen */
  hostSeenAt: Date | null;
}

/** Der Status folgt allein aus den Zeiten, es braucht keinen Hintergrund-Job. */
export function sessionStatus({ startsAt, startedAt, endedAt, hostSeenAt }: Times, now = Date.now()): SessionStatus {
  if (endedAt) return "ended";
  if (startedAt) return now - startedAt.getTime() < MAX_LENGTH ? "live" : "ended";
  if (now > Math.max(startsAt.getTime(), hostSeenAt?.getTime() ?? 0) + NO_SHOW_AFTER) return "ended";
  return now >= startsAt.getTime() - LOBBY_OPENS_BEFORE ? "open" : "planned";
}
