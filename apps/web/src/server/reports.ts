import { and, count, desc, eq, gt, isNotNull, isNull, lt, ne } from "drizzle-orm";
import { isDauerkino } from "@/lib/dauerkino";
import { isAdmin, mayModerate } from "@/lib/roles";
import { DECISION_LABELS, type ReportCategory, type ReportDecision } from "@/lib/reports";
import { getDb } from "./db";
import { messages, reports, session, staffLog, user, watchSessions } from "./schema";
import { blockUser, logStaff, type Account } from "./staff";
import { getHub } from "./store";

const DAY = 24 * 60 * 60_000;
/** So lange bleiben erledigte Meldungen als Nachweis. Steht so auch in der Datenschutzerklärung. */
const KEEP_CLOSED = 180 * DAY;
const KEEP_LOG = 365 * DAY;
const PER_PERSON = 20;
const GUESTS_PER_DAY = 200;

export interface Target {
  kind: "user" | "session";
  userId: string;
  sessionId: string | null;
  subject: string;
}

/** Findet, was gemeint ist: eine Person (mit der Session, in der sie auffiel) oder eine Session. */
export async function findTarget({ username, sessionId }: { username?: string | null; sessionId?: string | null }): Promise<Target | null> {
  const db = getDb();
  const [found] = sessionId ? await db.select().from(watchSessions).where(eq(watchSessions.id, sessionId)) : [];
  if (username) {
    const [who] = await db.select().from(user).where(eq(user.username, username.toLowerCase()));
    return who ? { kind: "user", userId: who.id, sessionId: found?.id ?? null, subject: `@${who.username}` } : null;
  }
  return found ? { kind: "session", userId: found.hostId, sessionId: found.id, subject: `Jam „${found.title}“` } : null;
}

/** Versteht Links zu Profilen und Sessions sowie Nutzernamen. */
export function parseTarget(text: string): { username?: string; sessionId?: string } {
  const sessionId = text.match(/\/s\/([\w-]{6,64})/)?.[1];
  if (sessionId) return { sessionId };
  const username = text.match(/\/u\/([\w.]{3,40})/)?.[1] ?? text.trim().match(/^@?([\w.]{3,40})$/)?.[1];
  return username ? { username } : {};
}

/** Hält fest, wie es zum Zeitpunkt der Meldung aussah. Später kann es gelöscht oder geändert sein. */
async function evidence(target: Target): Promise<string> {
  const db = getDb();
  if (target.kind === "session") {
    const [s] = await db.select().from(watchSessions).where(eq(watchSessions.id, target.sessionId!));
    return [s?.title, s?.description, s?.url].filter(Boolean).join("\n");
  }
  const [who] = await db.select({ name: user.name, bio: user.bio }).from(user).where(eq(user.id, target.userId));
  const written = target.sessionId
    ? await db
        .select({ text: messages.text })
        .from(messages)
        .where(and(eq(messages.sessionId, target.sessionId), eq(messages.userId, target.userId)))
        .orderBy(desc(messages.createdAt))
        .limit(20)
    : [];
  return [`Name: ${who?.name}`, who?.bio && `Profil: ${who.bio}`, ...written.reverse().map((m) => `Chat: ${m.text}`)].filter(Boolean).join("\n");
}

export async function createReport(
  target: Target,
  input: { reporterId: string | null; email: string | null; category: ReportCategory; detail: string },
): Promise<string | null> {
  const db = getDb();
  const today = gt(reports.createdAt, new Date(Date.now() - DAY));
  const [recent] = await db
    .select({ n: count() })
    .from(reports)
    .where(and(today, input.reporterId ? eq(reports.reporterId, input.reporterId) : isNull(reports.reporterId)));
  if ((recent?.n ?? 0) >= (input.reporterId ? PER_PERSON : GUESTS_PER_DAY))
    return "Gerade gehen zu viele Meldungen ein. Schreib uns bitte an die Adresse im Impressum.";
  await db.insert(reports).values({ ...target, ...input, evidence: await evidence(target) });
  return null;
}

const shown = { id: reports.id, subject: reports.subject, createdAt: reports.createdAt, decision: reports.decision, note: reports.note };

export const ownReports = (userId: string) =>
  getDb().select(shown).from(reports).where(eq(reports.reporterId, userId)).orderBy(desc(reports.id)).limit(20);

/** Eingriffe gegen die eigene Person, damit niemand ohne Begründung dasteht. */
export const decisionsAbout = (userId: string) =>
  getDb()
    .select(shown)
    .from(reports)
    .where(and(eq(reports.userId, userId), isNotNull(reports.decision), ne(reports.decision, "none")))
    .orderBy(desc(reports.id))
    .limit(20);

export async function reportsOverview() {
  const db = getDb();
  const list = (where: ReturnType<typeof isNull>, limit: number) =>
    db
      .select({ report: reports, username: user.username })
      .from(reports)
      .leftJoin(user, eq(user.id, reports.userId))
      .where(where)
      .orderBy(desc(reports.id))
      .limit(limit);
  const [open, closed] = await Promise.all([
    list(isNull(reports.decision), 100),
    list(isNotNull(reports.decision), 30),
  ]);
  return { open, closed };
}

export async function decideReport(by: Account, id: number, decision: ReportDecision, note: string | null): Promise<string | null> {
  const db = getDb();
  const [report] = await db.select().from(reports).where(and(eq(reports.id, id), isNull(reports.decision)));
  if (!report) return "Diese Meldung ist schon erledigt.";
  if (decision !== "none" && !note) return "Bitte begründe den Eingriff. Die betroffene Person sieht den Text.";
  const { userId, sessionId } = report;
  const [target] = userId ? await db.select({ id: user.id, role: user.role }).from(user).where(eq(user.id, userId)) : [];
  if (target && !isAdmin(by) && !mayModerate(by, target)) return "Über diese Meldung entscheidet ein Admin.";

  if (decision === "messages") {
    if (!userId || !sessionId) return "Hier gibt es keine Nachrichten zu löschen.";
    await db
      .update(messages)
      .set({ deletedAt: new Date() })
      .where(and(eq(messages.sessionId, sessionId), eq(messages.userId, userId), isNull(messages.deletedAt)));
    await getHub()?.clearMessages(sessionId, userId);
  }
  if (decision === "session") {
    if (report.kind !== "session" || !sessionId || isDauerkino(sessionId)) return "Diesen Jam gibt es nicht mehr.";
    await getHub()?.end(sessionId);
    await db.delete(watchSessions).where(eq(watchSessions.id, sessionId));
  }
  if (decision === "block") {
    if (!userId) return "Dieses Konto gibt es nicht mehr.";
    const problem = await blockUser(by, userId, note!, 0);
    if (problem) return problem;
  }
  await db.update(reports).set({ decision, note, closedAt: new Date() }).where(eq(reports.id, id));
  await logStaff(by.id, "report", `Meldung zu ${report.subject}: ${DECISION_LABELS[decision]}`, userId);
  return null;
}

/** Hält die Fristen aus der Datenschutzerklärung ein: abgelaufene Anmeldungen samt IP-Adresse und alte Meldungen. */
export async function cleanUp() {
  const db = getDb();
  await db.delete(session).where(lt(session.expiresAt, new Date()));
  await db.delete(reports).where(lt(reports.closedAt, new Date(Date.now() - KEEP_CLOSED)));
  await db.delete(staffLog).where(lt(staffLog.createdAt, new Date(Date.now() - KEEP_LOG)));
}
