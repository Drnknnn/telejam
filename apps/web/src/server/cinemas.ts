import { asc, eq, inArray, max, sql } from "drizzle-orm";
import { BREAKS } from "@/lib/breaks";
import { CINEMA_ICONS, cinemaId, cursorAfter, iconPath, isIcon, lineup, type CinemaIcon, type OnAir } from "@/lib/dauerkino";
import { isAdmin } from "@/lib/roles";
import { saveAvatar } from "./avatars";
import { CINEMA_TEXT, DAUERKINO_FILMS, DAUERKINO_ROOMS, type ChannelFilm } from "./dauerkino-films";
import { getDb } from "./db";
import { ensureFilm } from "./films";
import { avatars, cinemaFilms, cinemas, films, user, watchSessions } from "./schema";
import { logStaff, type Account } from "./staff";
import { getHub } from "./store";

export type Cinema = typeof cinemas.$inferSelect;
export interface CinemaFilm {
  id: number;
  video: string;
  seconds: number;
  problem: string | null;
  filmId: number;
  title: string;
  year: number | null;
  poster: string | null;
}

export const videoUrl = (video: string) => `https://www.youtube.com/watch?v=${video}`;

/** Alle Räume oder die genannten, jeweils mit Programm und laufendem Jam */
export async function loadCinemas(ids?: string[]) {
  const db = getDb();
  const [rooms, list] = await Promise.all([
    db
      .select({ cinema: cinemas, session: watchSessions, image: user.image })
      .from(cinemas)
      .innerJoin(user, eq(user.id, cinemas.id))
      .leftJoin(watchSessions, eq(watchSessions.id, cinemas.id))
      .where(ids && inArray(cinemas.id, ids))
      .orderBy(asc(cinemas.position), asc(cinemas.id)),
    db
      .select({
        cinemaId: cinemaFilms.cinemaId,
        id: cinemaFilms.id,
        video: cinemaFilms.video,
        seconds: cinemaFilms.seconds,
        problem: cinemaFilms.problem,
        filmId: cinemaFilms.filmId,
        title: films.title,
        year: films.year,
        poster: films.poster,
      })
      .from(cinemaFilms)
      .innerJoin(films, eq(films.id, cinemaFilms.filmId))
      .where(ids && inArray(cinemaFilms.cinemaId, ids))
      .orderBy(asc(cinemaFilms.position), asc(cinemaFilms.id)),
  ]);
  return rooms.map((r) => ({ ...r, films: list.filter((f) => f.cinemaId === r.cinema.id) as CinemaFilm[] }));
}
export type LoadedCinema = Awaited<ReturnType<typeof loadCinemas>>[number];

export function onAir({ cinema, session }: Pick<LoadedCinema, "cinema" | "session">): OnAir {
  const open = session && !session.endedAt;
  return {
    currentId: cinema.currentId,
    cursor: cinema.cursor,
    endsAt: open ? (cinema.endsAt?.getTime() ?? null) : null,
    startsAt: open && cinema.nextId !== null ? (session.startedAt?.getTime() ?? null) : null,
  };
}

export interface Upcoming {
  title: string;
  year: number | null;
  startsAt: string;
}

/** Was in den Räumen nach dem gezeigten Film kommt. In der Pause ist das schon der angekündigte. */
export async function cinemaPlans(ids: string[], count: number, now = Date.now()) {
  const loaded = ids.length ? await loadCinemas(ids) : [];
  return new Map(
    loaded.map((room) => {
      const air = onAir(room);
      const paused = air.startsAt !== null && air.startsAt > now;
      const next = lineup(room.films, air, now)
        .filter((n) => !paused || n.film.id !== room.cinema.nextId)
        .filter((n) => n.film.id !== room.cinema.currentId || paused)
        .slice(0, count)
        .map(({ film, startsAt }): Upcoming => ({ title: film.title, year: film.year, startsAt: new Date(startsAt).toISOString() }));
      return [
        room.cinema.id,
        { position: room.cinema.position, breaks: room.cinema.breaks, breakUntil: paused ? new Date(air.startsAt!).toISOString() : null, next },
      ] as const;
    }),
  );
}

/** Legt den Film an, notfalls nur mit Titel und Jahr. Bild und Beschreibung ergänzt dann das tägliche Aufräumen. */
async function filmFor({ tmdbId, title, year, seconds, genres }: ChannelFilm): Promise<number> {
  const known = await ensureFilm({ tmdbId }).catch(() => null);
  if (known) return known.id;
  const db = getDb();
  await db.insert(films).values({ tmdbId, title, year, runtime: Math.round(seconds / 60), genres }).onConflictDoNothing();
  const [row] = await db.select({ id: films.id }).from(films).where(eq(films.tmdbId, tmdbId));
  return row!.id;
}

const look = (icon: CinemaIcon) => ({ color: CINEMA_ICONS[icon].color, image: iconPath(icon) });
const texts = (title: string, description: string) => ({ name: title, displayUsername: title, bio: description });
const account = (id: string, title: string, icon: CinemaIcon) => ({ id, username: id.replace(/^[^-]+-/, "channel."), ...texts(title, CINEMA_TEXT), ...look(icon) });

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
/** Zeichen oder eigenes Bild. Die Farbe bleibt beim eigenen Bild, sie scheint nur durch, wo es durchsichtig ist. */
async function setPicture(tx: Tx, id: string, picture: string) {
  if (!isIcon(picture)) return saveAvatar(id, picture, tx);
  await tx.delete(avatars).where(eq(avatars.userId, id));
  await tx.update(user).set(look(picture)).where(eq(user.id, id));
}

/** Füllt die Channels (im Code: Dauerkino) beim allerersten Start. Danach gehört das Programm den Admins. */
export async function seedCinemas(programme: Partial<Record<CinemaIcon, ChannelFilm[]>> = DAUERKINO_FILMS) {
  const db = getDb();
  if ((await db.select({ id: cinemas.id }).from(cinemas).limit(1)).length) return;
  for (const [position, { key, title }] of DAUERKINO_ROOMS.entries()) {
    const id = cinemaId(key);
    const list = programme[key] ?? [];
    const ids: number[] = [];
    for (const film of list) ids.push(await filmFor(film));
    await db.transaction(async (tx) => {
      await tx.insert(user).values(account(id, title, key)).onConflictDoNothing();
      await tx.insert(cinemas).values({ id, title, description: CINEMA_TEXT, position, breaks: Object.keys(BREAKS) });
      if (!list.length) return;
      const rows = await tx
        .insert(cinemaFilms)
        .values(list.map(({ video, seconds }, i) => ({ cinemaId: id, position: i, video, seconds, filmId: ids[i]! })))
        .returning();
      // Läuft der Raum schon aus der Zeit vor der Verwaltung, spielt der Film dort zu Ende.
      const [running] = await tx.select().from(watchSessions).where(eq(watchSessions.id, id));
      const film = running?.startedAt && rows.find((f) => videoUrl(f.video) === running.url);
      if (film)
        await tx
          .update(cinemas)
          .set({ currentId: film.id, cursor: film.position, endsAt: new Date(running.startedAt!.getTime() + film.seconds * 1000) })
          .where(eq(cinemas.id, id));
    });
  }
}

export interface CinemaInput {
  title: string;
  description: string;
  /** Name eines Zeichens oder Bilddaten, null lässt das Bild, wie es ist. */
  picture: string | null;
  active: boolean;
  breaks: string[];
  /** Ohne id ist der Film neu im Programm. */
  films: { id: number | null; video: string; seconds: number; film: { tmdbId: number | null; filmId: number | null } }[];
  /** Platz, an dem es nach dem laufenden Film weitergehen soll, falls der nicht mehr im Programm steht */
  resumeAt: number | null;
  /** Programm, das beim Öffnen der Seite galt. So überschreiben sich zwei Admins nicht gegenseitig. */
  known: number[];
}

const TOGETHER = 10;
const ADMINS_ONLY = "Channels verwalten nur Admins.";

/** Speichert einen Raum samt Programm. Was gerade läuft, spielt immer zu Ende. */
export async function saveCinema(by: Account, id: string, input: CinemaInput): Promise<string | null> {
  if (!isAdmin(by)) return ADMINS_ONLY;
  if (input.active && !input.films.length) return "Ein geöffneter Channel braucht mindestens einen Film.";
  const db = getDb();
  const [room] = await loadCinemas([id]);
  if (!room) return "Diesen Channel gibt es nicht mehr.";
  if (room.films.map((f) => f.id).join() !== input.known.join()) return "Das Programm wurde inzwischen woanders geändert. Lade die Seite neu.";

  const filmIds: number[] = [];
  // Aus einer Playlist kommen viele Filme auf einmal, einzeln dauerte das zu lang.
  for (let i = 0; i < input.films.length; i += TOGETHER) {
    const found = await Promise.all(
      input.films.slice(i, i + TOGETHER).map(async (entry) => {
        const old = room.films.find((f) => f.id === entry.id);
        if (entry.id !== null && old?.video !== entry.video) return "Dieses Programm passt nicht zum Channel. Lade die Seite neu.";
        if (old && entry.film.filmId === old.filmId) return old.filmId;
        const film = await ensureFilm(entry.film).catch(() => null);
        return film?.id ?? `Zu einem Film fehlen gerade die Angaben (Platz ${input.films.indexOf(entry) + 1}). Versuch es noch einmal oder ordne ihn neu zu.`;
      }),
    );
    for (const id of found) {
      if (typeof id === "string") return id;
      filmIds.push(id);
    }
  }

  await db.transaction(async (tx) => {
    const kept = input.films.flatMap((f) => f.id ?? []);
    for (const { id: gone } of room.films) if (!kept.includes(gone)) await tx.delete(cinemaFilms).where(eq(cinemaFilms.id, gone));
    for (const [position, { id: filmEntry, video, seconds }] of input.films.entries()) {
      const values = { position, filmId: filmIds[position]! };
      if (filmEntry === null) await tx.insert(cinemaFilms).values({ cinemaId: id, video, seconds, ...values });
      else await tx.update(cinemaFilms).set(values).where(eq(cinemaFilms.id, filmEntry));
    }
    await tx
      .update(cinemas)
      .set({
        title: input.title,
        description: input.description,
        active: input.active,
        breaks: input.breaks,
        cursor: input.resumeAt ?? cursorAfter(room.films, input.films, room.cinema),
      })
      .where(eq(cinemas.id, id));
    await tx.update(user).set({ ...texts(input.title, input.description), updatedAt: new Date() }).where(eq(user.id, id));
    if (input.picture) await setPicture(tx, id, input.picture);
  });
  await logStaff(by.id, "cinema", `${input.title}: ${room.cinema.active === input.active ? "geändert" : input.active ? "geöffnet" : "geschlossen"}`);
  return null;
}

/** Neue Räume sind geschlossen, bis ein Programm drinsteht. */
export async function createCinema(by: Account, title: string, picture: string): Promise<{ id: string } | { error: string }> {
  if (!isAdmin(by)) return { error: ADMINS_ONLY };
  const db = getDb();
  const id = cinemaId(crypto.randomUUID().replaceAll("-", "").slice(0, 8));
  const [last] = await db.select({ position: max(cinemas.position) }).from(cinemas);
  await db.transaction(async (tx) => {
    await tx.insert(user).values(account(id, title, "klassiker"));
    await setPicture(tx, id, picture);
    await tx.insert(cinemas).values({ id, title, description: CINEMA_TEXT, position: (last?.position ?? -1) + 1, active: false, breaks: Object.keys(BREAKS) });
  });
  await logStaff(by.id, "cinema", `${title}: angelegt`);
  return { id };
}

export async function deleteCinema(by: Account, id: string): Promise<string | null> {
  if (!isAdmin(by)) return ADMINS_ONLY;
  const db = getDb();
  const all = await db.select().from(cinemas);
  const room = all.find((c) => c.id === id);
  if (!room) return null;
  // Ohne jeden Raum würde der nächste Start das Anfangsprogramm wieder anlegen.
  if (all.length === 1) return "Der letzte Channel lässt sich nur schließen, nicht löschen.";
  await getHub()?.remove(id);
  await db.delete(user).where(eq(user.id, id));
  await logStaff(by.id, "cinema", `${room.title}: gelöscht`);
  return null;
}

/** Tauscht den Platz mit dem Nachbarn. */
export async function moveCinema(by: Account, id: string, step: -1 | 1) {
  if (!isAdmin(by)) return;
  const db = getDb();
  const ids = (await db.select({ id: cinemas.id }).from(cinemas).orderBy(asc(cinemas.position), asc(cinemas.id))).map((c) => c.id);
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to]!, ids[from]!];
  await db.transaction(async (tx) => {
    for (const [position, cinema] of ids.entries()) await tx.update(cinemas).set({ position }).where(eq(cinemas.id, cinema));
  });
}

/** Bricht den laufenden Film ab. Bis zur nächsten vollen Stunde ist dann Pause. */
export async function stopFilm(by: Account, id: string) {
  if (!isAdmin(by)) return;
  const [room] = await getDb()
    .update(cinemas)
    .set({ endsAt: sql`least(${cinemas.endsAt}, now() - interval '10 seconds')` })
    .where(eq(cinemas.id, id))
    .returning();
  if (room) await logStaff(by.id, "cinema", `${room.title}: laufenden Film abgebrochen`);
}
