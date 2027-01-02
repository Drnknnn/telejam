import { and, count, desc, eq, gt, ilike, inArray, isNull, notLike, or, sql, type SQL } from "drizzle-orm";
import { MAX_LENGTH, NO_SHOW_AFTER, sessionStatus, type SessionStatus } from "@/lib/status";
import { ANY_CINEMA, isDauerkino } from "@/lib/dauerkino";
import type { Provider, StaffRole } from "@flickmates/shared";
import { cache } from "react";
import { cinemaPlans, type Upcoming } from "./cinemas";
import { getDb } from "./db";
import { films, follows, reminders, user, watchSessions } from "./schema";
import { getHub } from "./store";
import { videoCover } from "@/lib/video";

export interface Host {
  id: string;
  name: string;
  username: string;
  color: string;
  image: string | null;
  /** Rolle im Team von TeleJam */
  role: StaffRole | null;
}

export interface SessionCardData {
  id: string;
  title: string;
  provider: Provider;
  tags: string[];
  isPrivate: boolean;
  /** Läuft im Dauerkino, also ohne Host */
  auto: boolean;
  /** Platz im Dauerkino */
  position: number;
  /** Im Dauerkino ist Pause, und der Film beginnt erst dann. */
  breakUntil: string | null;
  /** Nächster Film im Dauerkino */
  next: Upcoming | null;
  startsAt: string;
  startedAt: string | null;
  status: SessionStatus;
  viewers: number;
  going: number;
  host: Host;
  /** Ohne id ist es kein Film aus dem Katalog, sondern ein YouTube-Video mit dem Titel der Session. */
  film: { id: number | null; title: string; year: number | null; runtime: number | null; genres: string[]; poster: string | null; backdrop: string | null };
}

const hostColumns = {
  id: user.id,
  name: user.name,
  username: sql<string>`coalesce(${user.username}, ${user.id})`,
  color: user.color,
  image: user.image,
  role: user.role,
};

const upcoming = () =>
  and(
    isNull(watchSessions.endedAt),
    or(
      gt(watchSessions.startedAt, new Date(Date.now() - MAX_LENGTH)),
      and(isNull(watchSessions.startedAt), gt(sql`greatest(${watchSessions.startsAt}, ${watchSessions.hostSeenAt})`, new Date(Date.now() - NO_SHOW_AFTER).toISOString())),
    ),
  );

/** Stellvertreter für Sessions ohne Film, damit alle Seiten ein Bild und einen Titel haben. */
function videoFilm(session: { title: string; url: string | null }) {
  const cover = videoCover(session.url);
  return { id: null, tmdbId: null, title: session.title, year: null, runtime: null, genres: [], overview: null, poster: cover, backdrop: cover };
}

/** Gehört an jede Abfrage, deren Ergebnis auch Fremde sehen. */
const listed = () => eq(watchSessions.isPrivate, false);

async function list(where: SQL | undefined, options: { limit?: number; newestFirst?: boolean } = {}) {
  const rows = await getDb()
    .select({
      session: watchSessions,
      host: hostColumns,
      film: {
        id: films.id,
        title: films.title,
        year: films.year,
        runtime: films.runtime,
        genres: films.genres,
        poster: films.poster,
        backdrop: films.backdrop,
      },
      going: sql<number>`(select count(*)::int from ${reminders} where ${reminders.sessionId} = ${watchSessions.id})`,
    })
    .from(watchSessions)
    .innerJoin(user, eq(user.id, watchSessions.hostId))
    .leftJoin(films, eq(films.id, watchSessions.filmId))
    .where(where)
    .orderBy(options.newestFirst ? desc(watchSessions.startsAt) : watchSessions.startsAt)
    .limit(options.limit ?? 200);
  const hub = getHub();
  const plans = await cinemaPlans(rows.map((r) => r.session.id).filter(isDauerkino), 1);
  return Promise.all(
    rows.map(
      async ({ session: s, host, film, going }): Promise<SessionCardData> => ({
        id: s.id,
        title: s.title,
        provider: s.provider,
        tags: s.tags,
        isPrivate: s.isPrivate,
        auto: isDauerkino(s.id),
        position: plans.get(s.id)?.position ?? 0,
        breakUntil: plans.get(s.id)?.breakUntil ?? null,
        next: plans.get(s.id)?.next[0] ?? null,
        startsAt: s.startsAt.toISOString(),
        startedAt: s.startedAt?.toISOString() ?? null,
        status: sessionStatus(s),
        viewers: (await hub?.viewers(s.id)) ?? 0,
        going,
        host,
        film: film ?? videoFilm(s),
      }),
    ),
  );
}

/** Alles öffentlich Laufende und Geplante. Leiste und Seite teilen sich die Abfrage. */
export const upcomingSessions = cache(() => list(and(listed(), upcoming())));

/** Private Sessions sieht auf einem Profil nur der Host selbst. */
const byHost = (hostId: string, viewerId?: string) =>
  and(eq(watchSessions.hostId, hostId), viewerId === hostId ? undefined : listed());
export const hostSessions = (hostId: string, viewerId?: string) => list(and(byHost(hostId, viewerId), upcoming()));
export const filmSessions = (filmId: number) => list(and(eq(watchSessions.filmId, filmId), listed(), upcoming()));

export const pastSessions = (hostId: string, viewerId?: string) =>
  list(and(byHost(hostId, viewerId), sql`not (${upcoming()})`), { limit: 12, newestFirst: true });

/** Eigene und zugesagte Sessions, auch private. Nur für die Person selbst. */
export async function joinedSessions(userId: string) {
  const ids = getDb().select({ id: reminders.sessionId }).from(reminders).where(eq(reminders.userId, userId));
  return list(and(or(inArray(watchSessions.id, ids), eq(watchSessions.hostId, userId)), upcoming()));
}

export const followedHosts = cache(async (userId: string): Promise<(Host & { live: boolean })[]> => {
  const db = getDb();
  const hosts = await db
    .select(hostColumns)
    .from(follows)
    .innerJoin(user, eq(user.id, follows.hostId))
    .where(eq(follows.followerId, userId));
  if (!hosts.length) return [];
  const live = await db
    .select({ hostId: watchSessions.hostId })
    .from(watchSessions)
    .where(
      and(
        inArray(watchSessions.hostId, hosts.map((h) => h.id)),
        listed(),
        isNull(watchSessions.endedAt),
        gt(watchSessions.startedAt, new Date(Date.now() - MAX_LENGTH)),
      ),
    );
  const liveIds = new Set(live.map((l) => l.hostId));
  return hosts
    .map((h) => ({ ...h, live: liveIds.has(h.id) }))
    .sort((a, b) => Number(b.live) - Number(a.live) || a.name.localeCompare(b.name));
});

export async function sessionDetails(id: string, viewerId?: string) {
  const db = getDb();
  const [row] = await db
    .select({ session: watchSessions, host: hostColumns, film: films })
    .from(watchSessions)
    .innerJoin(user, eq(user.id, watchSessions.hostId))
    .leftJoin(films, eq(films.id, watchSessions.filmId))
    .where(eq(watchSessions.id, id));
  if (!row) return null;
  const going = await db
    .select(hostColumns)
    .from(reminders)
    .innerJoin(user, eq(user.id, reminders.userId))
    .where(eq(reminders.sessionId, id));
  return { ...row, film: row.film ?? videoFilm(row.session), status: sessionStatus(row.session), going, joined: going.some((g) => g.id === viewerId) };
}

export async function profile(username: string, viewerId?: string) {
  const db = getDb();
  const [who] = await db
    .select({ ...hostColumns, bio: user.bio })
    .from(user)
    .where(eq(user.username, username.toLowerCase()));
  if (!who) return null;
  const [followers] = await db.select({ n: count() }).from(follows).where(eq(follows.hostId, who.id));
  const [mine] = viewerId
    ? await db
        .select()
        .from(follows)
        .where(and(eq(follows.hostId, who.id), eq(follows.followerId, viewerId)))
    : [];
  return { ...who, followers: followers?.n ?? 0, following: Boolean(mine) };
}

export async function search(query: string) {
  const like = `%${query.replace(/[%_\\]/g, "\\$&")}%`;
  const [sessions, hosts, filmRows] = await Promise.all([
    list(and(or(ilike(watchSessions.title, like), ilike(films.title, like)), listed(), upcoming()), { limit: 12 }),
    getDb()
      .select(hostColumns)
      .from(user)
      .where(or(ilike(user.username, like), ilike(user.name, like)))
      .limit(12),
    getDb().select().from(films).where(ilike(films.title, like)).limit(12),
  ]);
  return { sessions, hosts, films: filmRows };
}

export const popularHosts = cache(async (limit = 12): Promise<(Host & { followers: number; bio: string | null })[]> => {
  const followers = sql<number>`count(*)::int`;
  return getDb()
    .select({ ...hostColumns, bio: user.bio, followers })
    .from(follows)
    .innerJoin(user, eq(user.id, follows.hostId))
    // Das Dauerkino hat in der Leiste einen eigenen Platz.
    .where(notLike(user.id, ANY_CINEMA))
    .groupBy(user.id)
    .orderBy(desc(followers))
    .limit(limit);
});
