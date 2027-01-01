import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { appUrl } from "./env";
import type { RoomUser } from "./rooms";
import { avatars, user } from "./schema";

export const AVATAR_DATA = /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/=]+)$/;

/** Ersetzt das Profilbild, null entfernt es. Jedes Bild bekommt eine neue Adresse, so zeigt kein Browser ein altes. */
export async function saveAvatar(userId: string, dataUrl: string | null, db: Pick<ReturnType<typeof getDb>, "transaction"> = getDb()) {
  const [, type, base64] = (dataUrl && AVATAR_DATA.exec(dataUrl)) || [];
  if (dataUrl && !base64) throw new Error("Kein gültiges Bild");
  await db.transaction(async (tx) => {
    await tx.delete(avatars).where(eq(avatars.userId, userId));
    const id = randomUUID();
    if (type && base64) await tx.insert(avatars).values({ id, userId, type, data: Buffer.from(base64, "base64") });
    await tx.update(user).set({ image: base64 ? `/avatar/${id}` : null }).where(eq(user.id, userId));
  });
}

export async function readAvatar(id: string) {
  const [row] = await getDb().select({ type: avatars.type, data: avatars.data }).from(avatars).where(eq(avatars.id, id));
  return row ?? null;
}

/** Mit Domain, denn die Sidebar des Plugins läuft unter einer anderen Adresse. */
export const fullImageUrl = (image: string | null) => image && new URL(image, appUrl()).href;

/** So sehen andere im Raum ein Konto. */
export const roomUser = (who: typeof user.$inferSelect): RoomUser => ({
  id: who.id,
  name: who.name,
  username: who.username ?? who.id,
  color: who.color,
  image: fullImageUrl(who.image),
});
