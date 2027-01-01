import { createCipheriv, createDecipheriv, createHmac, hkdfSync } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { authSecret } from "../env";
import { discordLinks } from "../schema";

/**
 * Discord verlangt, dass Daten aus seiner Schnittstelle verschlüsselt gespeichert werden.
 * Gleicher Text ergibt immer dasselbe Ergebnis, sonst ließe sich ein schon verbundenes Konto nicht finden.
 */
const MARK = "v1.";
const keys = () => {
  const bytes = Buffer.from(hkdfSync("sha256", authSecret(), "", "telejam discord_links", 64));
  return { cipher: bytes.subarray(0, 32), nonce: bytes.subarray(32) };
};

export function seal(text: string) {
  const { cipher, nonce } = keys();
  const iv = createHmac("sha256", nonce).update(text).digest().subarray(0, 12);
  const box = createCipheriv("aes-256-gcm", cipher, iv);
  const body = Buffer.concat([box.update(text, "utf8"), box.final()]);
  return MARK + Buffer.concat([iv, box.getAuthTag(), body]).toString("base64url");
}

/** null, wenn der Eintrag zu einem früheren AUTH_SECRET gehört. Dann verbindet man sich einfach neu. */
export function unseal(sealed: string): string | null {
  try {
    const raw = Buffer.from(sealed.slice(MARK.length), "base64url");
    const box = createDecipheriv("aes-256-gcm", keys().cipher, raw.subarray(0, 12));
    box.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([box.update(raw.subarray(28)), box.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Einträge aus der Zeit davor. Läuft bei jedem Start und findet danach nichts mehr. */
export async function sealOldLinks() {
  const db = getDb();
  for (const row of await db.select().from(discordLinks))
    if (!row.discordId.startsWith(MARK))
      await db
        .update(discordLinks)
        .set({ discordId: seal(row.discordId), discordName: seal(row.discordName) })
        .where(eq(discordLinks.userId, row.userId));
}
