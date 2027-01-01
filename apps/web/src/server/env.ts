export const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

export function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET fehlt. Siehe apps/web/.env.example");
  return secret;
}

/** Schlüssel von Clerk. Ohne sie läuft der eingebaute Login, zum Beispiel lokal und in den Testabenden. */
export function clerkKeys(): { publishableKey: string; secretKey: string } | null {
  const [publishableKey, secretKey] = [process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, process.env.CLERK_SECRET_KEY];
  if (!publishableKey && !secretKey) return null;
  if (!publishableKey || !secretKey) throw new Error("Für Clerk fehlt einer der beiden Schlüssel. Siehe apps/web/.env.example");
  return { publishableKey, secretKey };
}
export const clerkEnabled = () => clerkKeys() !== null;

/** App, Bot und Server bei Discord. Ohne diese Angaben gibt es den Ton nur direkt über TeleJam. */
export function discordKeys() {
  const names = ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_BOT_TOKEN", "DISCORD_GUILD_ID"] as const;
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length === names.length) return null;
  if (missing.length) throw new Error(`Für Discord fehlt noch: ${missing.join(", ")}. Siehe docs/DISCORD.md`);
  const [clientId, clientSecret, botToken, guildId] = names.map((name) => process.env[name]!) as [string, string, string, string];
  /** Andere Adresse nur für Tests mit einem nachgestellten Discord */
  return { clientId, clientSecret, botToken, guildId, origin: process.env.DISCORD_ORIGIN || "https://discord.com" };
}
export const discordEnabled = () => discordKeys() !== null;

export function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
  const { TURN_URL, TURN_USERNAME, TURN_CREDENTIAL } = process.env;
  if (TURN_URL) servers.push({ urls: TURN_URL, username: TURN_USERNAME, credential: TURN_CREDENTIAL });
  return servers;
}

/** Angaben für Impressum und Datenschutzerklärung. Fehlen sie, sagen die Seiten das deutlich. */
export const operator = () => ({
  name: process.env.OPERATOR_NAME || null,
  /** Zeilen mit Komma getrennt */
  address: process.env.OPERATOR_ADDRESS?.split(",").map((line) => line.trim()).filter(Boolean) ?? [],
  email: process.env.OPERATOR_EMAIL || null,
  website: process.env.OPERATOR_WEBSITE || null,
  hoster: process.env.OPERATOR_HOSTER || null,
});

/** Nur https, damit ein Tippfehler in der Umgebung keinen kaputten Link ergibt. */
const link = (value: string | undefined) => (value?.startsWith("https://") ? value.replace(/\/$/, "") : null);

/** Quelltext dieser Fassung. Die AGPL verlangt den Link auch von veränderten Fassungen. */
export const sourceUrl = () => link(process.env.SOURCE_URL) ?? "https://github.com/Drnknnn/telejam";
export const kofiUrl = () => link(process.env.KOFI_URL);
/** Seiten des Plugins in den Stores. Fehlen sie, bietet /plugin die Testversion an. */
export const storeUrls = () => ({ chrome: link(process.env.CHROME_STORE_URL), firefox: link(process.env.FIREFOX_STORE_URL) });

/** Nutzernamen, die Meldungen bearbeiten dürfen */
export const adminNames = () =>
  (process.env.ADMIN_USERS ?? "").split(",").map((name) => name.trim().replace(/^@/, "").toLowerCase()).filter(Boolean);

/** Rund um die Uhr laufende Räume mit kostenlosen YouTube-Filmen */
export const dauerkinoEnabled = () => process.env.DAUERKINO === "1";

/** Der Demo-Player ersetzt Netflix beim Entwickeln und Testen. */
export const demoEnabled = () => process.env.NODE_ENV !== "production" || process.env.DEMO_PLAYER === "1";
