import { randomUUID } from "node:crypto";
import type { Provider } from "@flickmates/shared";
import { and, count, eq, inArray, isNotNull, isNull, like } from "drizzle-orm";
import { LOBBY_OPENS_BEFORE } from "@/lib/status";
import { TAGS } from "@/lib/tags";
import { getDb } from "./db";
import { COLORS, DESCRIPTIONS, FILM_CHAT, HOSTS, LOBBY_CHAT, VIEWER_NAMES, titlesFor } from "./demo-data";
import { appUrl, demoEnabled } from "./env";
import { ensureFilm, loadCatalogue, loadLinks, type Film } from "./films";
import type { ModEntry } from "./rooms";
import { channelMods, filmLinks, films, follows, messages, reminders, user, watchSessions } from "./schema";

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const PREFIX = "demo-";
export const isDemoUser = (id: string) => id.startsWith(PREFIX);
const demoHosted = like(watchSessions.hostId, `${PREFIX}%`);

export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
export const between = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
function some<T>(list: readonly T[], n: number): T[] {
  const pool = [...list];
  return Array.from({ length: Math.min(n, pool.length) }, () => pool.splice(between(0, pool.length - 1), 1)[0]!);
}

const hostId = (username: string) => `${PREFIX}host-${username}`;
const viewerId = (i: number) => `${PREFIX}viewer-${i}`;
const VIEWERS = VIEWER_NAMES.map((_, i) => viewerId(i));

function guard() {
  if (!demoEnabled()) throw new Error("Testdaten gibt es nur in der Entwicklung.");
}

async function seedUsers() {
  const now = Date.now();
  const person = (id: string, name: string, username: string, color: string, bio: string | null, picture: boolean) => ({
    id,
    name,
    username,
    displayUsername: name,
    // .invalid ist reserviert, an diese Adressen kann nie etwas verschickt werden.
    email: `${id}@demo.invalid`,
    color,
    bio,
    image: picture ? `${appUrl()}/demo/avatar/${id}` : null,
    createdAt: new Date(now - between(20, 700) * DAY),
  });
  await getDb()
    .insert(user)
    .values([
      ...HOSTS.map((h) => person(hostId(h.username), h.name, h.username, h.color, h.bio, true)),
      ...VIEWER_NAMES.map((name, i) => person(viewerId(i), name, `demo.${name}`, COLORS[i % COLORS.length]!, null, i % 5 < 2)),
    ])
    .onConflictDoNothing();
  await getDb()
    .insert(follows)
    .values(
      HOSTS.flatMap((h, i) =>
        some(VIEWERS, Math.round(VIEWERS.length * Math.max(0.05, 0.85 / (1 + i / 5) - Math.random() * 0.1))).map((followerId) => ({
          followerId,
          hostId: hostId(h.username),
        })),
      ),
    )
    .onConflictDoNothing();
}

/** Jeder Demo-Host bekommt drei feste Mods, damit das Zeichen im Chat zu sehen ist. */
export async function seedDemoMods() {
  guard();
  await getDb()
    .insert(channelMods)
    .values(
      HOSTS.flatMap((h, i) =>
        [0, 1, 2].map((k) => ({ hostId: hostId(h.username), userId: VIEWERS[(i * 7 + k * 31) % VIEWERS.length]! })),
      ),
    )
    .onConflictDoNothing();
}

/** Macht jemanden Echtes zum Mod aller Demo-Hosts, um die Moderation auszuprobieren. */
export async function modAtDemoHosts(userId: string): Promise<ModEntry[]> {
  guard();
  const hosts = await getDb().select({ id: user.id }).from(user).where(like(user.id, `${PREFIX}host-%`));
  return hosts.map(({ id }) => ({ hostId: id, byId: id, action: "mod", userId }));
}

interface Offer {
  film: Film;
  links: Partial<Record<Provider, string>>;
}

/** Filme samt bekannter Links aus der eigenen Datenbank. */
async function offers(): Promise<Offer[]> {
  const db = getDb();
  const [all, links] = await Promise.all([db.select().from(films).limit(400), db.select().from(filmLinks)]);
  const byFilm = Map.groupBy(links, (l) => l.filmId);
  // Mit Bild wirken die Seiten echter. Ohne TMDB-Schlüssel hat kein Film eins.
  const pretty = all.filter((f) => f.backdrop);
  return (pretty.length >= 10 ? pretty : all).map((film) => ({
    film,
    links: {
      demo: `${appUrl()}/demo/watch/${film.id}`,
      ...Object.fromEntries((byFilm.get(film.id) ?? []).map((l) => [l.provider, l.url])),
    },
  }));
}

type NewSession = typeof watchSessions.$inferInsert;

function invent(host: (typeof HOSTS)[number], list: Offer[], startsAt: Date, avoid: Set<number>, demoShare: number): NewSession {
  const fresh = list.filter((o) => !avoid.has(o.film.id));
  const pool = fresh.length ? fresh : list;
  const fitting = pool.filter((o) => o.film.genres.some((g) => host.genres.includes(g)));
  const { film, links } = pick(fitting.length ? fitting : pool);
  avoid.add(film.id);
  const real = (["netflix", "prime"] as const).filter((p) => links[p]);
  // Prime-Links kennt Wikidata selten. Sie werden bevorzugt, damit der Filter etwas zu zeigen hat.
  const provider: Provider = real.length === 0 || Math.random() < demoShare ? "demo" : real.includes("prime") ? "prime" : "netflix";
  const shared = film.genres.filter((g) => host.genres.includes(g));
  return {
    id: randomUUID().replaceAll("-", "").slice(0, 12),
    hostId: hostId(host.username),
    filmId: film.id,
    provider,
    url: links[provider],
    title: pick(titlesFor(shared.length ? shared : film.genres)),
    description: pick(DESCRIPTIONS),
    tags: some(TAGS, between(1, 3)),
    startsAt,
  };
}

/** Beginnt eine Session als bereits laufend. */
const running = (s: NewSession, startedAt: Date): NewSession => ({
  ...s,
  startsAt: startedAt,
  startedAt,
  playback: { started: true, playing: true, position: 0, at: startedAt.getTime() },
});

/** Ersetzt alle Demo-Sessions durch frische rund um die aktuelle Uhrzeit. */
export async function seedDemoSessions() {
  guard();
  const db = getDb();
  await db.delete(watchSessions).where(demoHosted);
  const list = await offers();
  if (!list.length) return;
  const now = Date.now();
  const used = new Set<number>();
  const hosts = some(HOSTS, HOSTS.length);
  const [onAir, lobbies] = [hosts.slice(0, 14), hosts.slice(14, 19)];

  const live = onAir.map((h, i) => {
    const s = invent(h, list, new Date(now), used, i % 2 ? 0 : 1);
    const runtime = list.find((o) => o.film.id === s.filmId)?.film.runtime ?? 100;
    return running(s, new Date(now - between(3, Math.max(10, runtime - 25)) * MINUTE));
  });
  const open = lobbies.map((h, i) => invent(h, list, new Date(now + (3 + i * 5) * MINUTE), used, 0.8));
  const planned = Array.from({ length: 34 }, (_, i) => {
    const at = new Date(now + Math.floor(i / 5) * DAY);
    const [hour, minute] = pick([[16, 0], [18, 30], [20, 15], [20, 15], [21, 0], [22, 30]] as const);
    at.setHours(hour, minute, 0, 0);
    if (at.getTime() < now + LOBBY_OPENS_BEFORE + 10 * MINUTE) at.setTime(at.getTime() + DAY);
    return invent(HOSTS[i % HOSTS.length]!, list, at, used, 0.15);
  });
  used.clear();
  const past = Array.from({ length: HOSTS.length * 4 }, (_, i) => {
    const at = new Date(now - between(1, 40) * DAY);
    return { ...running(invent(HOSTS[i % HOSTS.length]!, list, at, used, 0), at), endedAt: new Date(at.getTime() + 120 * MINUTE) };
  });
  await db.insert(watchSessions).values([...live, ...open, ...planned, ...past]);

  await db.insert(reminders).values(
    [...open, ...planned].flatMap((s) => some(VIEWERS, between(3, 70)).map((userId) => ({ userId, sessionId: s.id }))),
  );
  await db.insert(messages).values(
    [...live, ...open].flatMap((s) =>
      Array.from({ length: 28 }, (_, i) => ({
        id: randomUUID(),
        sessionId: s.id,
        userId: pick(VIEWERS),
        text: pick(s.startedAt ? FILM_CHAT : LOBBY_CHAT),
        createdAt: new Date(now - (28 - i) * 9_000),
      })),
    ),
  );
  // Laufzeit und Trailer liefert TMDB nur einzeln, deshalb nur für Filme, die gleich zu sehen sind.
  const shown = [...new Set([...live, ...open, ...planned].map((s) => s.filmId!))];
  for (let i = 0; i < shown.length; i += 8)
    await Promise.all(shown.slice(i, i + 8).map((filmId) => ensureFilm({ filmId }).catch(() => null)));
}

/** Nächster Abend eines Demo-Hosts, damit der Betrieb weiterläuft. */
export async function planNextDemoSession(id: string) {
  const host = HOSTS.find((h) => hostId(h.username) === id);
  if (!host) return;
  const list = await offers();
  if (list.length) await getDb().insert(watchSessions).values(invent(host, list, new Date(Date.now() + between(6, 28) * MINUTE), new Set(), 0.6));
}

export async function seedDemo() {
  guard();
  await seedUsers();
  await seedDemoMods();
  const catalogue = await loadCatalogue();
  await loadLinks(catalogue).catch((error: Error) => console.warn(`Film-Links nicht geladen: ${error.message}`));
  await seedDemoSessions();
}

/** Entfernt alle erfundenen Personen, ihre Sessions und Chats. Echte Konten und der Filmkatalog bleiben. */
export async function removeDemo() {
  guard();
  await getDb().delete(user).where(like(user.id, `${PREFIX}%`));
}

export async function demoStats() {
  const db = getDb();
  const n = (rows: { n: number }[]) => rows[0]?.n ?? 0;
  const [people, sessions, live, catalogue] = await Promise.all([
    db.select({ n: count() }).from(user).where(like(user.id, `${PREFIX}%`)),
    db.select({ n: count() }).from(watchSessions).where(demoHosted),
    db.select({ n: count() }).from(watchSessions).where(and(demoHosted, isNotNull(watchSessions.startedAt), isNull(watchSessions.endedAt))),
    db.select({ n: count() }).from(films),
  ]);
  return { people: n(people), sessions: n(sessions), live: n(live), films: n(catalogue) };
}

/** Sessions, in denen die Demo-Leute gerade sitzen sollten. */
export const demoRooms = () =>
  getDb()
    .select({
      id: watchSessions.id,
      hostId: watchSessions.hostId,
      provider: watchSessions.provider,
      onYoutube: watchSessions.onYoutube,
      startsAt: watchSessions.startsAt,
      startedAt: watchSessions.startedAt,
      runtime: films.runtime,
    })
    .from(watchSessions)
    .innerJoin(films, eq(films.id, watchSessions.filmId))
    .where(and(demoHosted, isNull(watchSessions.endedAt)));

export const demoPeople = () =>
  getDb()
    .select({ id: user.id, name: user.name, username: user.username, color: user.color, image: user.image })
    .from(user)
    .where(like(user.id, `${PREFIX}%`));

export async function closeStale(ids: string[]) {
  if (ids.length) await getDb().update(watchSessions).set({ endedAt: new Date() }).where(inArray(watchSessions.id, ids));
}
