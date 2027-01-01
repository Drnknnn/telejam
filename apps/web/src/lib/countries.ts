import type { Provider } from "@flickmates/shared";

/** Alle Länder, für die TMDB Angaben zu Streamingdiensten hat. */
export const COUNTRIES =
  "AD AE AG AL AO AR AT AU AZ BA BB BE BF BG BH BM BO BR BS BY BZ CA CD CH CI CL CM CO CR CU CV CY CZ DE DK DO DZ EC EE EG ES FI FJ FR GB GF GH GI GP GQ GR GT GY HK HN HR HU ID IE IL IN IQ IS IT JM JO JP KE KR KW LB LC LI LT LU LV LY MA MC MD ME MG MK ML MT MU MW MX MY MZ NE NG NI NL NO NZ OM PA PE PF PG PH PK PL PS PT PY QA RO RS RU SA SC SE SG SI SK SM SN SV TC TD TH TN TR TT TW TZ UA UG US UY VA VE XK YE ZA ZM ZW".split(
    " ",
  );
export const isCountry = (code: unknown): code is string => typeof code === "string" && COUNTRIES.includes(code);

const names = new Intl.DisplayNames("de", { type: "region" });
export const countryName = (code: string) => names.of(code) ?? code;

export interface CountryOption {
  code: string;
  name: string;
}
/** Nur auf dem Server aufrufen und weiterreichen, sonst können Namen und Reihenfolge im Browser abweichen. */
export const countryOptions = (): CountryOption[] =>
  COUNTRIES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, "de"));

export const TIME_ZONE_COOKIE = "zeitzone";

function fromTimeZone(timeZone: string): string | undefined {
  try {
    // Vereinheitlicht verschiedene Namen derselben Zone, etwa Asia/Kolkata und Asia/Calcutta.
    const zone = new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions().timeZone;
    return COUNTRIES.find((region) => {
      // Ältere Node-Versionen kennen nur die Eigenschaft, neuere nur die Funktion.
      const locale = new Intl.Locale("und", { region }) as Intl.Locale & { getTimeZones?: () => string[]; timeZones?: string[] };
      return (locale.getTimeZones?.() ?? locale.timeZones)?.includes(zone);
    });
  } catch {
    return undefined;
  }
}

function fromLanguage(header: string): string | undefined {
  try {
    return new Intl.Locale(header.split(/[,;]/)[0]!.trim()).maximize().region;
  } catch {
    return undefined;
  }
}

/**
 * Vorschlag, solange niemand sein Land gewählt hat. Die Zeitzone kommt vor der Sprache,
 * weil viele Browser auch außerhalb der USA auf „en-US“ stehen.
 */
export function guessCountry(hints: { ip?: string | null; timeZone?: string | null; language?: string | null }): string {
  const guesses = [
    () => hints.ip,
    () => hints.timeZone && fromTimeZone(hints.timeZone),
    () => hints.language && fromLanguage(hints.language),
  ];
  for (const guess of guesses) {
    const code = guess();
    if (isCountry(code)) return code;
  }
  return "DE";
}

/** Abo-Dienste, zu denen es Angaben je Land gibt */
export type StreamingProvider = Exclude<Provider, "youtube" | "demo">;
export const isStreaming = (provider: Provider): provider is StreamingProvider => provider === "netflix" || provider === "prime";
/** Läuft der Film in einem bestimmten Land? Bei YouTube zählt das Angebot von Netzkino. */
export type Offers = Record<Exclude<Provider, "demo">, boolean>;
