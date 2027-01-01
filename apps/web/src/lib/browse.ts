import type { Provider } from "@flickmates/shared";
import type { SessionStatus } from "./status";
import { dayKey } from "./days";

/** Was Auswahl und Filter von einem Jam wissen müssen */
export interface Jam {
  id: string;
  status: SessionStatus;
  startsAt: string;
  provider: Provider;
  tags: string[];
  viewers: number;
  going: number;
  /** Dauerkino, also ohne Host */
  auto?: boolean;
  host: { id: string };
  film: { title: string; genres: string[] };
}

/** Zeiten zum Filtern, so wie sie im Satz stehen. */
export const WHEN = {
  live: "gerade live",
  gleich: "kurz vor dem Start",
  heute: "heute",
  morgen: "morgen",
  woche: "in den nächsten 7 Tagen",
  alle: "egal wann",
} as const;
export type When = keyof typeof WHEN;

export interface Filters {
  genre?: string;
  wann: When;
  /** Nur Hosts, denen man folgt */
  gefolgt?: string;
  dienst?: string;
  tag?: string;
}

export interface Viewer {
  followed: ReadonlySet<string>;
  timeZone: string;
  now: number;
}

const WEEK = 7 * 86_400_000;

function inTime(s: Jam, when: When, { timeZone, now }: Viewer): boolean {
  if (when === "alle") return true;
  if (when === "live") return s.status === "live";
  if (s.status === "live") return false;
  if (when === "gleich") return s.status === "open";
  const start = Date.parse(s.startsAt);
  if (when === "woche") return start < now + WEEK;
  return dayKey(start, timeZone) === dayKey(now, timeZone, when === "morgen" ? 1 : 0);
}

export const matches = (s: Jam, f: Filters, viewer: Viewer): boolean =>
  (!f.genre || s.film.genres.includes(f.genre)) &&
  (!f.gefolgt || viewer.followed.has(s.host.id)) &&
  (!f.dienst || s.provider === f.dienst) &&
  (!f.tag || s.tags.includes(f.tag)) &&
  inTime(s, f.wann, viewer);

/** Echte Hosts stehen immer vor dem Dauerkino. */
export const byViewers = (a: Jam, b: Jam) => Number(a.auto ?? false) - Number(b.auto ?? false) || b.viewers - a.viewers || a.startsAt.localeCompare(b.startsAt);

const FEATURED = 8;

/**
 * Jams für das Karussell: laufende und geplante im Wechsel, Hosts, denen man folgt, zuerst.
 * Jeder Host und jeder Film kommt nur einmal vor. Das Dauerkino springt nur ein, wenn es sonst nichts gibt.
 */
export function pickFeatured<T extends Jam>(jams: T[], { followed, now }: Omit<Viewer, "timeZone">): T[] {
  const all = jams.filter((s) => !s.auto);
  if (!all.length) return [...jams].sort(byViewers).slice(0, 1);
  const mine = (s: T) => Number(followed.has(s.host.id));
  const seen = new Set<string>();
  const once = (s: T) => {
    const keys = [`host:${s.host.id}`, `film:${s.film.title}`];
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  };
  const live = all.filter((s) => s.status === "live").sort((a, b) => mine(b) - mine(a) || byViewers(a, b));
  const next = all
    .filter((s) => s.status !== "live" && Date.parse(s.startsAt) < now + WEEK)
    .sort((a, b) => mine(b) - mine(a) || b.going - a.going || a.startsAt.localeCompare(b.startsAt));
  const picked: T[] = [];
  // Ist eine Seite leer, füllt die andere den Platz.
  while (picked.length < FEATURED && (live.length || next.length)) {
    for (const queue of [live, next]) {
      while (queue.length && picked.length < FEATURED) {
        const s = queue.shift()!;
        if (!once(s)) continue;
        picked.push(s);
        break;
      }
    }
  }
  return picked;
}
