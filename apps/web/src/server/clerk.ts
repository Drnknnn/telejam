import { auth, clerkClient } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { user } from "./schema";
import { getHub } from "./store";

/** Was wir von Clerk übernehmen. Die E-Mail-Adresse bleibt dort, wir brauchen sie nicht. */
export interface ClerkAccount {
  id: string;
  username: string | null;
  createdAt: Date;
}

/** Das Konto bei Clerk, null wenn es dort gerade gelöscht wurde. */
async function load(id: string): Promise<ClerkAccount | null> {
  try {
    const found = await (await clerkClient()).users.getUser(id);
    return { id, username: found.username, createdAt: new Date(found.legalAcceptedAt ?? found.createdAt) };
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null;
    throw error;
  }
}

const find = async (id: string) => (await getDb().select().from(user).where(eq(user.id, id)))[0] ?? null;

/** Legt beim ersten Besuch unser Profil zum Clerk-Konto an. Mehrere Aufrufe gleichzeitig sind in Ordnung. */
export async function profileFor(account: ClerkAccount) {
  const wish = account.username ?? `gast_${crypto.randomUUID().slice(0, 6)}`;
  // Der Name kann schon vergeben sein, zum Beispiel an einen Demo-Host.
  for (const name of [wish, `${wish}_${crypto.randomUUID().slice(0, 4)}`]) {
    await getDb()
      .insert(user)
      .values({ id: account.id, name, username: name.toLowerCase(), displayUsername: name, termsAcceptedAt: account.createdAt })
      .onConflictDoNothing();
    const row = await find(account.id);
    if (row) return row;
  }
  throw new Error(`Kein freier Name für ${account.id}`);
}

export async function clerkUser() {
  const { userId } = await auth();
  if (!userId) return null;
  const known = await find(userId);
  if (known) return known;
  const account = await load(userId);
  return account && profileFor(account);
}

/** Zuerst bei Clerk: Scheitert das, ist noch nichts verloren, und umgekehrt entstünde beim nächsten Besuch ein leeres Profil. */
export async function deleteAccount(id: string) {
  await (await clerkClient()).users.deleteUser(id);
  // Alles Weitere löscht die Datenbank über die Verknüpfungen mit. Nur die offenen Räume wissen davon nichts.
  await getDb().delete(user).where(eq(user.id, id));
  await getHub()?.remove(id);
}
