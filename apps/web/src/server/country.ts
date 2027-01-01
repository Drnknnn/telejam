import { cookies, headers } from "next/headers";
import { safeZone } from "@/lib/days";
import { guessCountry, isCountry, TIME_ZONE_COOKIE } from "@/lib/countries";

/** Das gewählte Land, sonst ein Vorschlag aus der Anfrage. „cf-ipcountry“ gibt es nur hinter Cloudflare. */
export async function viewerCountry(me: { country: string | null } | null): Promise<string> {
  if (isCountry(me?.country)) return me.country;
  const [head, jar] = await Promise.all([headers(), cookies()]);
  return guessCountry({
    ip: head.get("cf-ipcountry"),
    timeZone: jar.get(TIME_ZONE_COOKIE)?.value,
    language: head.get("accept-language"),
  });
}

/** Zeitzone des Besuchers, damit „heute“ auch auf dem Server der richtige Tag ist. */
export const viewerZone = async () => safeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
