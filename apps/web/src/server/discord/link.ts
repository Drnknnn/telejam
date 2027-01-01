import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { getDb } from "../db";
import { appUrl, authSecret, discordKeys } from "../env";
import { discordLinks } from "../schema";
import { getHub } from "../store";
import { seal, unseal } from "./vault";

export const STATE_COOKIE = "discord_state";
export type LinkResult = "ok" | "abgebrochen" | "belegt" | "fehler";

const key = () => new TextEncoder().encode(authSecret());
const redirectUri = () => `${appUrl()}/discord/callback`;

/** Zurück geht es nur auf diese beiden Seiten, nie auf fremde Adressen. */
export const returnPath = (wish: string | null) => (wish && /^\/s\/[\w-]{1,64}$/.test(wish) ? wish : "/einstellungen");

/** Merkt sich, wer verbinden will. Ohne passenden Stand lässt sich niemandem ein fremdes Konto unterschieben. */
export const signState = (userId: string, nonce: string, next: string) =>
  new SignJWT({ nonce, next })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setAudience("discord")
    .setExpirationTime("10m")
    .sign(key());

export async function readState(cookie: string | undefined) {
  if (!cookie) return null;
  try {
    const { payload } = await jwtVerify(cookie, key(), { audience: "discord", algorithms: ["HS256"] });
    return { userId: payload.sub!, nonce: String(payload.nonce), next: returnPath(String(payload.next)) };
  } catch {
    return null;
  }
}

export function authorizeUrl(nonce: string) {
  const { clientId, origin } = discordKeys()!;
  const url = new URL("/oauth2/authorize", origin);
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri(),
    scope: "identify guilds.join",
    state: nonce,
  }).toString();
  return url;
}

/** Verbindet das Konto und holt die Person auf unseren Server. Der Schlüssel von Discord wird danach ungültig gemacht. */
export async function link(userId: string, code: string): Promise<LinkResult> {
  const { clientId, clientSecret, botToken, guildId, origin } = discordKeys()!;
  const api = async (path: string, init: RequestInit) => {
    const response = await fetch(`${origin}/api/v10${path}`, { ...init, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`Discord antwortet auf ${path.split("/")[1]} mit ${response.status}`);
    return response.status === 204 ? null : response.json().catch(() => null);
  };
  const form = (fields: Record<string, string>): RequestInit => ({
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}` },
    body: new URLSearchParams(fields),
  });

  const { access_token: token } = await api("/oauth2/token", form({ grant_type: "authorization_code", code, redirect_uri: redirectUri() }));
  try {
    const who = await api("/users/@me", { headers: { Authorization: `Bearer ${token}` } });
    const [taken] = await getDb().select().from(discordLinks).where(eq(discordLinks.discordId, seal(who.id)));
    if (taken && taken.userId !== userId) return "belegt";
    await api(`/guilds/${guildId}/members/${who.id}`, {
      method: "PUT",
      headers: { Authorization: `Bot ${botToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: token }),
    });
    const account = { discordId: seal(who.id), discordName: seal(who.global_name ?? who.username) };
    const [before] = await getDb().select().from(discordLinks).where(eq(discordLinks.userId, userId));
    if (before && before.discordId !== account.discordId) getHub()?.observer?.removed(userId);
    await getDb().insert(discordLinks).values({ userId, ...account }).onConflictDoUpdate({ target: discordLinks.userId, set: account });
    return "ok";
  } finally {
    await api("/oauth2/token/revoke", form({ token })).catch((error: Error) => console.warn(error.message));
  }
}

/** Name bei Discord, null ohne Verbindung */
export async function linkedName(userId: string) {
  const [row] = await getDb().select().from(discordLinks).where(eq(discordLinks.userId, userId));
  return row ? unseal(row.discordName) : null;
}

export async function unlink(userId: string) {
  await getDb().delete(discordLinks).where(eq(discordLinks.userId, userId));
  getHub()?.observer?.removed(userId);
}
