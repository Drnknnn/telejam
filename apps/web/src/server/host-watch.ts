import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { HOST_GONE_AFTER, LOBBY_OPENS_BEFORE, sessionStatus } from "@/lib/status";
import { isDauerkino } from "@/lib/dauerkino";
import { getDb } from "./db";
import { isDemoUser } from "./demo";
import type { RoomHub } from "./rooms";
import { watchSessions } from "./schema";

const DAY = 24 * 60 * 60_000;

/** Beendet Jams, deren Host nicht kommt oder verschwunden ist. So bleibt keine Lobby und kein Raum verwaist zurück. */
export function createHostWatch(hub: Pick<RoomHub, "hostHere" | "viewers" | "end">, now: () => number = Date.now) {
  /** Seit wann der Host eines laufenden Jams fehlt. Nach einem Neustart zählt es von vorn. */
  const goneSince = new Map<string, number>();

  return async () => {
    const at = now();
    const rows = await getDb()
      .select()
      .from(watchSessions)
      .where(
        and(
          isNull(watchSessions.endedAt),
          gt(watchSessions.startsAt, new Date(at - DAY)),
          lt(watchSessions.startsAt, new Date(at + LOBBY_OPENS_BEFORE)),
        ),
      );
    for (const id of goneSince.keys()) if (!rows.some((r) => r.id === id)) goneSince.delete(id);
    for (const row of rows) {
      // Demo-Hosts steuert der Demo-Betrieb, und das Dauerkino hat keinen Host.
      if (isDemoUser(row.hostId) || isDauerkino(row.id)) continue;
      const here = await hub.hostHere(row.id);
      if (here) goneSince.delete(row.id);
      if (here && !row.startedAt) {
        await getDb().update(watchSessions).set({ hostSeenAt: new Date(at) }).where(eq(watchSessions.id, row.id));
      } else if (sessionStatus(row, at) === "ended") {
        // Zeigt sich nirgends mehr. Nur wer noch in der Lobby wartet, muss es erfahren.
        if (await hub.viewers(row.id)) await hub.end(row.id);
      } else if (!here && row.startedAt) {
        const since = goneSince.get(row.id) ?? at;
        goneSince.set(row.id, since);
        if (at - since >= HOST_GONE_AFTER) await hub.end(row.id);
      }
    }
  };
}
