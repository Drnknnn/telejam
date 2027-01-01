import type { Playback } from "@flickmates/shared";
import { and, eq, lt } from "drizzle-orm";
import { afterCurrent, nextStart } from "@/lib/dauerkino";
import { loadCinemas, onAir, seedCinemas, videoUrl, type CinemaFilm, type LoadedCinema } from "./cinemas";
import { getDb } from "./db";
import type { RoomHub } from "./rooms";
import { cinemaFilms, cinemas, messages, watchSessions } from "./schema";
import { checkVideo } from "./youtube";

/** So lange bleibt das Filmende stehen, bevor die Pause beginnt. */
const TAIL = 3_000;
const KEEP_CHAT = 24 * 60 * 60_000;
const RETRY = 60_000;

interface Options {
  now?: () => number;
  /** Nennt den Grund, falls ein Video nicht mehr läuft */
  check?: (url: string) => Promise<{ problem: string | null }>;
  /** Füllt die Räume beim allerersten Start */
  seed?: () => Promise<void>;
}

/**
 * Das Dauerkino: In jedem Raum läuft ein Film nach dem anderen, auch wenn niemand zuschaut. Filme beginnen zur
 * vollen Stunde, bis dahin ist Pause und der Raum bleibt offen. Der Stand liegt in der Datenbank. So geht es nach einem
 * Neustart dort weiter, wo der Film ohne Unterbrechung wäre, und Änderungen aus der Verwaltung wirken sofort.
 */
export function createDauerkino(hub: Pick<RoomHub, "show" | "end">, { now = Date.now, check = checkVideo, seed = seedCinemas }: Options = {}) {
  /** Nach einem Fehler hat ein Raum kurz Ruhe. */
  const retryAt = new Map<string, number>();
  let seeded = false;
  let busy = false;

  /** Übernimmt Titel, Beschreibung und Filmzuordnung, falls ein Admin sie geändert hat. */
  async function refresh({ cinema, session }: LoadedCinema, film: CinemaFilm | undefined) {
    if (!session) return;
    const state = { title: cinema.title, description: cinema.description, filmId: film?.filmId ?? session.filmId };
    if (session.title === state.title && session.description === state.description && session.filmId === state.filmId) return;
    await getDb().update(watchSessions).set(state).where(eq(watchSessions.id, cinema.id));
    await hub.show(cinema.id, { title: cinema.title, filmTitle: film?.title, url: session.url!, playback: session.playback! });
  }

  async function firstPlayable(list: CinemaFilm[], name: string) {
    for (const film of list) {
      const { problem } = await check(videoUrl(film.video));
      if (problem !== film.problem) await getDb().update(cinemaFilms).set({ problem }).where(eq(cinemaFilms.id, film.id));
      if (!problem) return film;
      console.warn(`${name} überspringt „${film.title}“: ${problem}`);
    }
    throw new Error(`${name}: Kein Video ist abspielbar`);
  }

  async function advance(room: LoadedCinema) {
    const db = getDb();
    const { cinema, films } = room;
    const { id } = cinema;
    const session = room.session && !room.session.endedAt ? room.session : null;
    if (!cinema.active || !films.length) {
      if (!session) return;
      await db.update(cinemas).set({ endsAt: null, nextId: null }).where(eq(cinemas.id, id));
      return hub.end(id);
    }

    const air = onAir(room);
    const startsAt = air.startsAt;
    const announced = session && films.find((f) => f.id === cinema.nextId);
    if (announced && startsAt !== null && now() >= startsAt) {
      const endsAt = new Date(startsAt + announced.seconds * 1000);
      await db.update(cinemas).set({ currentId: announced.id, cursor: films.indexOf(announced), endsAt, nextId: null }).where(eq(cinemas.id, id));
      return;
    }
    if (session && cinema.nextId === null && air.endsAt !== null && now() < air.endsAt + TAIL)
      return refresh(room, films.find((f) => f.id === cinema.currentId));

    const upcoming = afterCurrent(films, cinema);
    if (announced && announced === upcoming.find((f) => !f.problem)) return refresh(room, announced);

    // Ändert sich das Programm in der Pause, bleibt es bei der angekündigten Uhrzeit.
    const at = startsAt !== null && startsAt > now() ? startsAt : nextStart(Math.max(now(), air.endsAt ?? 0));
    const next = await firstPlayable(upcoming, cinema.title);
    const playback: Playback = { started: true, playing: true, position: 0, at };
    const state = {
      title: cinema.title,
      description: cinema.description,
      filmId: next.filmId,
      url: videoUrl(next.video),
      startsAt: new Date(at),
      startedAt: new Date(at),
      endedAt: null,
      playback,
    };
    await db
      .insert(watchSessions)
      .values({ id, hostId: id, provider: "youtube", ...state })
      .onConflictDoUpdate({ target: watchSessions.id, set: state });
    await db.update(cinemas).set({ nextId: next.id }).where(eq(cinemas.id, id));
    await hub.show(id, { title: cinema.title, filmTitle: next.title, url: state.url, playback });
    await db.delete(messages).where(and(eq(messages.sessionId, id), lt(messages.createdAt, new Date(now() - KEEP_CHAT))));
  }

  /** Läuft alle paar Sekunden. */
  return async () => {
    if (busy) return;
    busy = true;
    try {
      if (!seeded) await seed();
      seeded = true;
      await Promise.all(
        (await loadCinemas())
          .filter(({ cinema }) => now() >= (retryAt.get(cinema.id) ?? 0))
          .map((room) =>
            advance(room).catch((error: Error) => {
              retryAt.set(room.cinema.id, now() + RETRY);
              console.warn(`Dauerkino: ${error.message}`);
            }),
          ),
      );
    } finally {
      busy = false;
    }
  };
}
