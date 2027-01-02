import type { StaffRole } from "@flickmates/shared";
import { and, count, desc, eq, gt, ilike, inArray, isNotNull, isNull, notLike, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { ANY_CINEMA } from "@/lib/dauerkino";
import { isAdmin, isBlocked, isStaff, mayModerate } from "@/lib/roles";
import { getDb } from "./db";
import { adminNames } from "./env";
import { channelBans, channelMods, messages, reports, session, staffLog, user, watchSessions } from "./schema";
import { getHub } from "./store";

export type Account = typeof user.$inferSelect;
type Action = typeof staffLog.$inferInsert["action"];

const MESSAGES = 30;
const RESULTS = 20;
const DAY = 24 * 60 * 60_000;

export async function logStaff(byId: string | null, action: Action, detail: string, userId: string | null = null) {
  await getDb().insert(staffLog).values({ byId, action, detail, userId });
}

/** Alle im Team, nach Kennung. Räume prüfen damit, wer eingreifen darf. */
export async function loadStaff(): Promise<Record<string, StaffRole>> {
  const rows = await getDb().select({ id: user.id, role: user.role }).from(user).where(isNotNull(user.role));
  return Object.fromEntries(rows.map((r) => [r.id, r.role!]));
}

const tellRooms = async () => void (await getHub()?.setStaff(await loadStaff()));

/** Wer in ADMIN_USERS steht, ist immer Admin. So kommt auf einem neuen Server der erste ins Team. */
export async function appointAdmins() {
  const names = adminNames();
  if (!names.length) return;
  const added = await getDb()
    .update(user)
    .set({ role: "admin" })
    .where(and(inArray(user.username, names), or(isNull(user.role), eq(user.role, "moderator"))))
    .returning({ id: user.id });
  if (added.length) await tellRooms();
}

export async function setRole(by: Account, userId: string, role: StaffRole | null): Promise<string | null> {
  if (!isAdmin(by)) return "Rollen vergeben nur Admins.";
  // Damit bleibt auch immer mindestens ein Admin übrig.
  if (by.id === userId) return "Deine eigene Rolle kann nur ein anderer Admin ändern.";
  const db = getDb();
  const [who] = await db.select().from(user).where(eq(user.id, userId));
  if (!who) return "Dieses Konto gibt es nicht mehr.";
  if (who.role === role) return null;
  if (role && isBlocked(who)) return "Dieses Konto ist gesperrt. Heb zuerst die Sperre auf.";
  if (role !== "admin" && adminNames().includes(who.username ?? "")) return "Dieser Admin ist auf dem Server fest eingetragen (ADMIN_USERS).";
  await db.update(user).set({ role }).where(eq(user.id, userId));
  // Im Team gelten keine Sperren einzelner Kanäle.
  if (role) await db.delete(channelBans).where(eq(channelBans.userId, userId));
  await logStaff(by.id, "role", role === "admin" ? "zum Admin gemacht" : role === "moderator" ? "zum Moderator gemacht" : "aus dem Team genommen", userId);
  await tellRooms();
  return null;
}

/** Sperrt das Konto auf der ganzen Seite: abgemeldet, aus allen Räumen, eigene Jams beendet. */
export async function blockUser(by: Account, userId: string, reason: string, days: number): Promise<string | null> {
  const db = getDb();
  const [who] = await db.select().from(user).where(eq(user.id, userId));
  if (!who) return "Dieses Konto gibt es nicht mehr.";
  if (!isStaff(by) || !mayModerate(by, who)) return "Dieses Konto darfst du nicht sperren.";
  if (!reason) return "Bitte begründe die Sperre. Die betroffene Person sieht den Text.";
  const now = new Date();
  const open = db
    .select({ id: watchSessions.id })
    .from(watchSessions)
    .where(isNull(watchSessions.endedAt));
  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set({ blockedAt: now, blockedUntil: days ? new Date(now.getTime() + days * DAY) : null, blockedReason: reason, role: null })
      .where(eq(user.id, userId));
    await tx.delete(session).where(eq(session.userId, userId));
    await tx.delete(channelMods).where(eq(channelMods.userId, userId));
    // Bei einer befristeten Sperre bleiben ältere Chats, wie sie waren.
    await tx
      .update(messages)
      .set({ deletedAt: now })
      .where(and(eq(messages.userId, userId), isNull(messages.deletedAt), days ? inArray(messages.sessionId, open) : undefined));
    await tx.update(watchSessions).set({ endedAt: now }).where(and(eq(watchSessions.hostId, userId), isNull(watchSessions.endedAt)));
  });
  await logStaff(by.id, "block", `${days ? `für ${days} ${days === 1 ? "Tag" : "Tage"}` : "dauerhaft"} gesperrt: ${reason}`, userId);
  await getHub()?.remove(userId);
  if (who.role) await tellRooms();
  return null;
}

export async function unblockUser(by: Account, userId: string) {
  await getDb().update(user).set({ blockedAt: null, blockedUntil: null, blockedReason: null }).where(eq(user.id, userId));
  await logStaff(by.id, "unblock", "entsperrt", userId);
}

/** Beendet einen fremden Jam. Räume des Dauerkinos schalten Admins in der Verwaltung ab. */
export async function endSession(by: Account, sessionId: string, reason: string): Promise<string | null> {
  const db = getDb();
  const [found] = await db
    .select({ id: watchSessions.id, title: watchSessions.title, host: { id: user.id, role: user.role } })
    .from(watchSessions)
    .innerJoin(user, eq(user.id, watchSessions.hostId))
    .where(and(eq(watchSessions.id, sessionId), isNull(watchSessions.endedAt), notLike(watchSessions.id, ANY_CINEMA)));
  if (!found) return "Dieser Jam ist schon zu Ende.";
  if (!mayModerate(by, found.host)) return "Diesen Jam darfst du nicht beenden.";
  if (!reason) return "Bitte nenn einen Grund.";
  await getHub()?.tellAll(sessionId, `Das Team von TeleJam beendet diesen Jam. Grund: ${reason}`);
  await (getHub()?.end(sessionId) ?? db.update(watchSessions).set({ endedAt: new Date() }).where(eq(watchSessions.id, sessionId)));
  await logStaff(by.id, "end", `Jam „${found.title}“ beendet: ${reason}`, found.host.id);
  return null;
}

const person = {
  id: user.id,
  name: user.name,
  username: sql<string>`coalesce(${user.username}, ${user.id})`,
  color: user.color,
  image: user.image,
  role: user.role,
};

/** Gesperrt und die Frist läuft noch */
export const blocked = () => and(isNotNull(user.blockedAt), or(isNull(user.blockedUntil), gt(user.blockedUntil, new Date())));
/** Die Konten des Dauerkinos sind keine Personen. */
const human = () => notLike(user.id, ANY_CINEMA);

/** Ohne Suche: das Team, die Gesperrten und die neuesten Konten. */
export async function usersOverview(query: string) {
  const db = getDb();
  const like = `%${query.replace(/[%_\\]/g, "\\$&")}%`;
  const shown = { ...person, createdAt: user.createdAt, blockedAt: user.blockedAt, blockedUntil: user.blockedUntil, reason: user.blockedReason };
  const list = (where: ReturnType<typeof and>, limit: number) =>
    db.select(shown).from(user).where(where).orderBy(desc(user.createdAt)).limit(limit);
  if (query) return { found: await list(and(human(), or(ilike(user.username, like), ilike(user.name, like))), RESULTS), team: [], banned: [], newest: [] };
  const [team, banned, newest] = await Promise.all([list(isNotNull(user.role), 100), list(blocked(), 100), list(human(), RESULTS)]);
  return { found: null, team: team.sort((a, b) => a.role!.localeCompare(b.role!) || a.name.localeCompare(b.name)), banned, newest };
}

/** Alles, was das Team über ein Konto wissen muss. Private Jams bleiben privat, es sei denn, sie wurden gemeldet. */
export async function accountOverview(username: string) {
  const db = getDb();
  const [who] = await db.select().from(user).where(and(eq(user.username, username.toLowerCase()), human()));
  if (!who) return null;
  const by = alias(user, "by");
  const [recent, [sent], bans, jams, reported, log] = await Promise.all([
    db
      .select({ id: messages.id, text: messages.text, at: messages.createdAt, deletedAt: messages.deletedAt, sessionId: watchSessions.id, title: watchSessions.title })
      .from(messages)
      .innerJoin(watchSessions, eq(watchSessions.id, messages.sessionId))
      .where(and(eq(messages.userId, who.id), eq(watchSessions.isPrivate, false)))
      .orderBy(desc(messages.createdAt))
      .limit(MESSAGES),
    db.select({ n: count() }).from(messages).where(eq(messages.userId, who.id)),
    db
      .select({ hostId: channelBans.hostId, name: user.name, until: channelBans.until, reason: channelBans.reason })
      .from(channelBans)
      .innerJoin(user, eq(user.id, channelBans.hostId))
      .where(and(eq(channelBans.userId, who.id), or(isNull(channelBans.until), gt(channelBans.until, new Date())))),
    db
      .select({ id: watchSessions.id, title: watchSessions.title, startsAt: watchSessions.startsAt })
      .from(watchSessions)
      .where(and(eq(watchSessions.hostId, who.id), isNull(watchSessions.endedAt), eq(watchSessions.isPrivate, false), gt(watchSessions.startsAt, new Date(Date.now() - DAY / 2))))
      .orderBy(watchSessions.startsAt)
      .limit(20),
    db.select({ n: count() }).from(reports).where(eq(reports.userId, who.id)),
    db
      .select({ id: staffLog.id, detail: staffLog.detail, at: staffLog.createdAt, by: by.name })
      .from(staffLog)
      .leftJoin(by, eq(by.id, staffLog.byId))
      .where(eq(staffLog.userId, who.id))
      .orderBy(desc(staffLog.id))
      .limit(20),
  ]);
  return { who, recent, messages: sent?.n ?? 0, bans, jams, reports: reported[0]?.n ?? 0, log };
}

export async function staffHistory() {
  const by = alias(user, "by");
  return getDb()
    .select({ id: staffLog.id, action: staffLog.action, detail: staffLog.detail, at: staffLog.createdAt, by: by.name, name: user.name, username: user.username })
    .from(staffLog)
    .leftJoin(user, eq(user.id, staffLog.userId))
    .leftJoin(by, eq(by.id, staffLog.byId))
    .orderBy(desc(staffLog.id))
    .limit(100);
}
