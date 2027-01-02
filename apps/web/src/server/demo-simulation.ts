import { LOBBY_OPENS_BEFORE, NO_SHOW_AFTER } from "@/lib/status";
import { REACTIONS, playsInLobby } from "@flickmates/shared";
import { between, closeStale, demoPeople, demoRooms, isDemoUser, pick, planNextDemoSession, seedDemoMods, seedDemoSessions } from "./demo";
import { FILM_CHAT, HOST_CHAT, HOST_CLIPS, LOBBY_CHAT } from "./demo-data";
import { appUrl } from "./env";
import type { Room, RoomHub, RoomUser } from "./rooms";

const TICK = 4000;
const MINUTE = 60_000;
type Row = Awaited<ReturnType<typeof demoRooms>>[number];

/** Ein Raum, in dem erfundene Zuschauer sitzen. */
interface Cast {
  room: Room;
  /** Bei YouTube schauen alle auf der Webseite, sonst mit Plugin */
  client: "web" | "ext";
  hostConn: string;
  bots: string[];
  size: number;
  live: boolean;
  nextPause: number;
  resumeAt: number;
}

/**
 * Belebt die Testdaten: Demo-Hosts starten pünktlich, pausieren ab und zu, Zuschauer kommen, gehen und schreiben.
 * Läuft über dieselben Räume wie echte Leute, damit sich Sync und Plugin allein testen lassen.
 */
export function startDemoSimulation(hub: RoomHub) {
  const casts = new Map<string, Cast>();
  let people: RoomUser[] = [];
  let busy = false;
  let checked = false;

  const sit = (room: Room, client: Cast["client"], who: RoomUser) => {
    const id = `demo:${crypto.randomUUID()}`;
    room.join({ id, user: who, client, send: () => {}, close: () => {} });
    return id;
  };

  async function enter(row: Row): Promise<Cast | null> {
    const host = people.find((p) => p.id === row.hostId);
    const room = host && (await hub.open(row.id));
    if (!room) return null;
    const live = Boolean(row.startedAt);
    // Wenige große und viele kleine Runden, wie auf jeder Streaming-Seite.
    const size = Math.round((live ? 14 : 5) + (live ? 170 : 40) * Math.random() ** 3);
    const client = playsInLobby(row.provider, row.onYoutube) ? "web" : "ext";
    const cast: Cast = {
      room,
      client,
      hostConn: sit(room, client, host),
      bots: [],
      size,
      live,
      nextPause: Date.now() + between(2, 5) * MINUTE,
      resumeAt: 0,
    };
    casts.set(row.id, cast);
    const clip = HOST_CLIPS[host.id];
    if (clip) room.playClip(cast.hostConn, `${appUrl()}/demo/host/${clip.file}.mp4`, clip.video);
    fill(cast, size);
    return cast;
  }

  function fill(cast: Cast, n: number) {
    for (let i = 0; i < n; i++) {
      const who = pick(people);
      // Der Host kommt nicht als sein eigener Zuschauer, doppelte Namen auch nicht.
      if (who.id.startsWith("demo-host-") || cast.room.has((id) => id === who.id)) continue;
      cast.bots.push(sit(cast.room, cast.client, who));
    }
  }

  async function play(row: Row, cast: Cast) {
    const now = Date.now();
    const { room, hostConn } = cast;
    if (!row.startedAt && now >= row.startsAt.getTime()) {
      await room.handle(hostConn, { type: "host.start", delay: 15 });
      return;
    }
    if (row.startedAt) cast.live = true;
    if (cast.bots.length < cast.size && Math.random() < 0.6) fill(cast, between(1, 2));
    else if (Math.random() < 0.4) {
      const [conn] = cast.bots.splice(between(0, cast.bots.length - 1), 1);
      if (conn) room.leave(conn);
    }

    if (cast.resumeAt && now >= cast.resumeAt) {
      cast.resumeAt = 0;
      cast.nextPause = now + between(4, 8) * MINUTE;
      await room.handle(hostConn, { type: "host.control", playing: true });
    }
    // Schreiben und pausieren lohnt sich nur, wenn jemand Echtes zusieht.
    if (!room.has((id) => !isDemoUser(id)) || !cast.bots.length) return;
    if (cast.live && !cast.resumeAt && now >= cast.nextPause) {
      cast.resumeAt = now + 12_000;
      await room.handle(hostConn, { type: "chat", text: "Kurze Pause, gleich geht es weiter" });
      await room.handle(hostConn, { type: "host.control", playing: false });
    }
    if (Math.random() < 0.7) await room.handle(pick(cast.bots), { type: "chat", text: pick(cast.live ? FILM_CHAT : LOBBY_CHAT) });
    if (Math.random() < 0.08) await room.handle(hostConn, { type: "chat", text: pick(HOST_CHAT) });
    if (cast.live && Math.random() < 0.5) await room.handle(pick(cast.bots), { type: "reaction", emoji: pick(REACTIONS) });
  }

  async function tick() {
    let rows = await demoRooms();
    const now = Date.now();
    if (!checked) {
      checked = true;
      // Lag das Testsystem länger still, sind alle Zeiten veraltet.
      const fresh = rows.filter((r) => r.startedAt && now - r.startedAt.getTime() < (r.runtime ?? 100) * MINUTE);
      if (rows.length && fresh.length < 5) {
        await seedDemoSessions();
        rows = await demoRooms();
      }
    }
    if (rows.length && !casts.size) {
      people = (await demoPeople()).map((p) => ({ ...p, username: p.username ?? p.id }));
      await seedDemoMods();
    }

    const current = new Set(rows.map((r) => r.id));
    for (const id of [...casts.keys()].filter((id) => !current.has(id))) {
      casts.delete(id);
      await hub.end(id);
    }
    for (const row of rows) {
      const length = (row.runtime || 100) * MINUTE;
      const over = row.startedAt
        ? now - row.startedAt.getTime() > length
        : now > row.startsAt.getTime() + NO_SHOW_AFTER;
      if (over) {
        casts.delete(row.id);
        await hub.end(row.id);
        await closeStale([row.id]);
        await planNextDemoSession(row.hostId);
      } else if (row.startedAt || now >= row.startsAt.getTime() - LOBBY_OPENS_BEFORE) {
        const cast = casts.get(row.id) ?? (await enter(row));
        if (cast) await play(row, cast);
      }
    }
  }

  setInterval(() => {
    if (busy) return;
    busy = true;
    tick()
      .catch((error: Error) => console.warn(`Demo-Betrieb: ${error.message}`))
      .finally(() => (busy = false));
  }, TICK).unref();
}
