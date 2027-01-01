import { inArray, sql } from "drizzle-orm";
import type { Offers } from "@/lib/countries";
import { getDb } from "./db";
import { filmOffers } from "./schema";
import { hasTmdb, tmdb } from "./tmdb";

/** Nummern bei TMDB, jeweils mit dem Tarif mit Werbung. Prime Video läuft je nach Land unter 9 oder 119, hinter YouTube steht Netzkino. */
const PROVIDER_IDS: Record<keyof Offers, number[]> = { netflix: [8, 1796], prime: [9, 119, 2100], youtube: [28] };
const MAX_AGE = 24 * 60 * 60_000;
const TIMEOUT = 2500;
const PAUSE = 60_000;

type Row = typeof filmOffers.$inferSelect;
/** Antwortet TMDB nicht, warten die nächsten Seitenaufrufe nicht jedes Mal erneut. */
let pausedUntil = 0;

async function load(tmdbId: number): Promise<Row> {
  type Kind = "flatrate" | "free" | "ads";
  const { results } = await tmdb<{ results: Record<string, Partial<Record<Kind, { provider_id: number }[]>>> }>(
    `/movie/${tmdbId}/watch/providers`,
    {},
    TIMEOUT,
  );
  const countries = (ids: number[], kinds: Kind[] = ["flatrate"]) =>
    Object.entries(results)
      .filter(([, offer]) => kinds.some((kind) => offer[kind]?.some((p) => ids.includes(p.provider_id))))
      .map(([code]) => code);
  return {
    tmdbId,
    netflix: countries(PROVIDER_IDS.netflix),
    prime: countries(PROVIDER_IDS.prime),
    youtube: countries(PROVIDER_IDS.youtube, ["free", "ads"]),
    checkedAt: new Date(),
  };
}

/** Wo die Filme im Abo oder kostenlos laufen. Filme ohne Eintrag im Ergebnis sind unbekannt, nicht etwa nirgends verfügbar. */
export async function offersIn(country: string, tmdbIds: number[]): Promise<Map<number, Offers>> {
  if (!tmdbIds.length) return new Map();
  const db = getDb();
  const rows = new Map(
    (await db.select().from(filmOffers).where(inArray(filmOffers.tmdbId, tmdbIds))).map((row) => [row.tmdbId, row]),
  );
  const outdated = [...new Set(tmdbIds)].filter((id) => Date.now() - (rows.get(id)?.checkedAt.getTime() ?? 0) > MAX_AGE);
  if (outdated.length && hasTmdb() && Date.now() > pausedUntil) {
    const answers = await Promise.allSettled(outdated.map(load));
    const fresh = answers.flatMap((a) => (a.status === "fulfilled" ? [a.value] : []));
    if (!fresh.length) pausedUntil = Date.now() + PAUSE;
    for (const row of fresh) rows.set(row.tmdbId, row);
    if (fresh.length)
      await db
        .insert(filmOffers)
        .values(fresh)
        .onConflictDoUpdate({
          target: filmOffers.tmdbId,
          set: { netflix: sql`excluded.netflix`, prime: sql`excluded.prime`, youtube: sql`excluded.youtube`, checkedAt: sql`excluded.checked_at` },
        });
  }
  return new Map(
    [...rows].map(([id, row]) => [
      id,
      { netflix: row.netflix.includes(country), prime: row.prime.includes(country), youtube: row.youtube.includes(country) },
    ]),
  );
}
