import type { ChatModes, UserCard } from "@flickmates/shared";
import { and, count, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { fullImageUrl } from "./avatars";
import { getDb } from "./db";
import type { ModEntry } from "./rooms";
import { channelBans, channelModes, channelMods, follows, messages, modLog, user, watchSessions } from "./schema";

const RECENT = 20;
const MODES_OFF: ChatModes = { slow: 0, followersOnly: false, delay: 0 };

const isMod = (hostId: string, userId: string) => and(eq(channelMods.hostId, hostId), eq(channelMods.userId, userId));
const isBan = (hostId: string, userId: string) => and(eq(channelBans.hostId, hostId), eq(channelBans.userId, userId));
/** Abgelaufene Sperren bleiben stehen, bis sie überschrieben werden, zählen aber nicht mehr. */
const active = () => or(isNull(channelBans.until), gt(channelBans.until, new Date()));

/** Speichert einen Eingriff samt Verlauf. Ob er erlaubt ist, prüft vorher der Raum oder die Aktion. */
export async function saveModeration(entry: ModEntry) {
  const { hostId, byId } = entry;
  const now = new Date();
  await getDb().transaction(async (tx) => {
    const log = (values: Pick<typeof modLog.$inferInsert, "action" | "userId" | "minutes" | "detail">) =>
      tx.insert(modLog).values({ hostId, byId, ...values });

    switch (entry.action) {
      case "delete": {
        const [gone] = await tx.update(messages).set({ deletedAt: now }).where(eq(messages.id, entry.messageId)).returning();
        await log({ action: "delete", userId: entry.userId, detail: gone?.text });
        return;
      }
      case "clear":
        await tx
          .update(messages)
          .set({ deletedAt: now })
          .where(and(eq(messages.sessionId, entry.sessionId), isNull(messages.deletedAt)));
        await log({ action: "clear" });
        return;
      case "ban": {
        const ban = { byId, until: entry.until === null ? null : new Date(entry.until), reason: entry.reason, createdAt: now };
        await tx
          .insert(channelBans)
          .values({ hostId, userId: entry.userId, ...ban })
          .onConflictDoUpdate({ target: [channelBans.hostId, channelBans.userId], set: ban });
        // Wer gesperrt ist, kann nicht gleichzeitig moderieren.
        await tx.delete(channelMods).where(isMod(hostId, entry.userId));
        const running = tx
          .select({ id: watchSessions.id })
          .from(watchSessions)
          .where(and(eq(watchSessions.hostId, hostId), isNull(watchSessions.endedAt)));
        await tx
          .update(messages)
          .set({ deletedAt: now })
          .where(and(eq(messages.userId, entry.userId), inArray(messages.sessionId, running), isNull(messages.deletedAt)));
        await log({ action: "ban", userId: entry.userId, minutes: entry.minutes, detail: entry.reason });
        return;
      }
      case "unban":
        await tx.delete(channelBans).where(isBan(hostId, entry.userId));
        await log({ action: "unban", userId: entry.userId });
        return;
      case "mod":
        await tx.insert(channelMods).values({ hostId, userId: entry.userId }).onConflictDoNothing();
        await tx.delete(channelBans).where(isBan(hostId, entry.userId));
        await log({ action: "mod", userId: entry.userId });
        return;
      case "unmod":
        await tx.delete(channelMods).where(isMod(hostId, entry.userId));
        await log({ action: "unmod", userId: entry.userId });
        return;
      case "modes":
        await tx
          .insert(channelModes)
          .values({ hostId, ...entry.modes })
          .onConflictDoUpdate({ target: channelModes.hostId, set: entry.modes });
    }
  });
}

/** Mods, Sperren und Regeln eines Kanals, wie ein Raum sie beim Öffnen braucht. */
export async function loadChannel(hostId: string) {
  const db = getDb();
  const [mods, bans, [modes]] = await Promise.all([
    db.select({ id: channelMods.userId }).from(channelMods).where(eq(channelMods.hostId, hostId)),
    db
      .select({ userId: channelBans.userId, until: channelBans.until, reason: channelBans.reason })
      .from(channelBans)
      .where(and(eq(channelBans.hostId, hostId), active())),
    db.select().from(channelModes).where(eq(channelModes.hostId, hostId)),
  ]);
  return {
    mods: mods.map((m) => m.id),
    bans: bans.map((b) => ({ ...b, until: b.until?.getTime() ?? null })),
    modes: modes ? { slow: modes.slow, followersOnly: modes.followersOnly, delay: modes.delay } : MODES_OFF,
  };
}

export async function isFollower(hostId: string, userId: string) {
  const [row] = await getDb()
    .select({ id: follows.followerId })
    .from(follows)
    .where(and(eq(follows.hostId, hostId), eq(follows.followerId, userId)));
  return Boolean(row);
}

export async function userCard(hostId: string, sessionId: string, userId: string, withHistory: boolean): Promise<UserCard | null> {
  const db = getDb();
  const [who] = await db.select().from(user).where(eq(user.id, userId));
  if (!who) return null;
  const [follow] = await db
    .select({ since: follows.createdAt })
    .from(follows)
    .where(and(eq(follows.hostId, hostId), eq(follows.followerId, userId)));
  return {
    id: who.id,
    name: who.name,
    username: who.username ?? who.id,
    color: who.color,
    image: fullImageUrl(who.image),
    createdAt: who.createdAt.getTime(),
    follows: Boolean(follow),
    followsSince: follow?.since?.getTime() ?? null,
    history: withHistory ? await history(hostId, sessionId, userId) : null,
  };
}

async function history(hostId: string, sessionId: string, userId: string): Promise<UserCard["history"]> {
  const db = getDb();
  // Was in anderen privaten Sessions geschrieben wurde, geht Mods nichts an.
  const written = and(
    eq(messages.userId, userId),
    eq(watchSessions.hostId, hostId),
    or(eq(watchSessions.id, sessionId), eq(watchSessions.isPrivate, false)),
  );
  const [[ban], [sent], [bans], recent] = await Promise.all([
    db
      .select({ until: channelBans.until, reason: channelBans.reason, by: user.name })
      .from(channelBans)
      .leftJoin(user, eq(user.id, channelBans.byId))
      .where(and(isBan(hostId, userId), active())),
    db.select({ n: count() }).from(messages).innerJoin(watchSessions, eq(watchSessions.id, messages.sessionId)).where(written),
    db
      .select({ n: count() })
      .from(modLog)
      .where(and(eq(modLog.hostId, hostId), eq(modLog.userId, userId), eq(modLog.action, "ban"))),
    db
      .select({ id: messages.id, text: messages.text, at: messages.createdAt, deletedAt: messages.deletedAt })
      .from(messages)
      .innerJoin(watchSessions, eq(watchSessions.id, messages.sessionId))
      .where(written)
      .orderBy(desc(messages.createdAt))
      .limit(RECENT),
  ]);
  return {
    ban: ban ? { until: ban.until?.getTime() ?? null, by: ban.by, reason: ban.reason } : null,
    messages: sent?.n ?? 0,
    bans: bans?.n ?? 0,
    recent: recent.map((m) => ({ id: m.id, text: m.text, at: m.at.getTime(), deleted: Boolean(m.deletedAt) })),
  };
}

const person = { id: user.id, name: user.name, username: sql<string>`coalesce(${user.username}, ${user.id})`, color: user.color, image: user.image };

/** Alles für die Seite „Moderation“ des Hosts. */
export async function channelOverview(hostId: string) {
  const db = getDb();
  const by = alias(user, "by");
  const [mods, bans, log, moderates] = await Promise.all([
    db
      .select(person)
      .from(channelMods)
      .innerJoin(user, eq(user.id, channelMods.userId))
      .where(eq(channelMods.hostId, hostId))
      .orderBy(user.name),
    db
      .select({ ...person, until: channelBans.until, reason: channelBans.reason, by: by.name })
      .from(channelBans)
      .innerJoin(user, eq(user.id, channelBans.userId))
      .leftJoin(by, eq(by.id, channelBans.byId))
      .where(and(eq(channelBans.hostId, hostId), active()))
      .orderBy(desc(channelBans.createdAt)),
    db
      .select({
        id: modLog.id,
        action: modLog.action,
        minutes: modLog.minutes,
        detail: modLog.detail,
        at: modLog.createdAt,
        by: by.name,
        name: user.name,
      })
      .from(modLog)
      .leftJoin(user, eq(user.id, modLog.userId))
      .leftJoin(by, eq(by.id, modLog.byId))
      .where(eq(modLog.hostId, hostId))
      .orderBy(desc(modLog.id))
      .limit(50),
    db
      .select(person)
      .from(channelMods)
      .innerJoin(user, eq(user.id, channelMods.hostId))
      .where(eq(channelMods.userId, hostId))
      .orderBy(user.name),
  ]);
  return { mods, bans, log, moderates };
}

export type LogEntry = Awaited<ReturnType<typeof channelOverview>>["log"][number];
