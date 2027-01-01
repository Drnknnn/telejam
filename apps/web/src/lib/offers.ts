import type { Provider } from "@flickmates/shared";
import type { Offers } from "./countries";

const VISIBLE = 8;
/** Die besten Treffer der Suche bleiben immer sichtbar, auch wenn viele andere Filme verfügbar sind. */
const ALWAYS = 4;

/** Bei welchen der eingeschalteten Dienste der Film geht. Ohne Angaben kommt jeder in Frage. */
export const availableOn = (offers: Offers | null, active: Provider[]): Provider[] =>
  active.filter((p) => p === "demo" || !offers || offers[p]);

/** Erst Filme, die bei einem eingeschalteten Dienst laufen, zuletzt die gesperrten. Sonst bleibt die Reihenfolge der Suche. */
export function byOffer<T extends { offers: Offers | null }>(hits: T[], active: Provider[]): T[] {
  const rank = ({ offers }: T) => {
    if (offers && active.some((p) => p !== "demo" && offers[p])) return 0;
    return availableOn(offers, active).length ? 1 : 2;
  };
  const sorted = (list: T[]) => list.toSorted((a, b) => rank(a) - rank(b));
  return sorted([...hits.slice(0, ALWAYS), ...sorted(hits.slice(ALWAYS)).slice(0, VISIBLE - ALWAYS)]);
}
