import type { ChatMessage, Playback } from "@flickmates/shared";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { isStreaming } from "@/lib/countries";
import { isDauerkino } from "@/lib/dauerkino";
import { VIDEO_LABEL } from "@/lib/video";
import { getDb } from "./db";
import { iceServers } from "./env";
import { saveLink } from "./films";
import { isFollower, loadChannel, saveModeration, userCard } from "./moderation";
import type { RoomHub, RoomStore } from "./rooms";
import { films, messages, user, watchSessions } from "./schema";
import { loadStaff } from "./staff";

export const dbStore: RoomStore = {
  async load(sessionId) {
    const db = getDb();
    const [row] = await db
      .select({ session: watchSessions, filmTitle: films.title })
      .from(watchSessions)
      .leftJoin(films, eq(films.id, watchSessions.filmId))
      .where(and(eq(watchSessions.id, sessionId), isNull(watchSessions.endedAt)));
    if (!row) return null;
    const history = await db
      .select({ message: messages, name: user.name, color: user.color })
      .from(messages)
      .innerJoin(user, eq(user.id, messages.userId))
      .where(and(eq(messages.sessionId, sessionId), isNull(messages.deletedAt)))
      .orderBy(desc(messages.createdAt))
      .limit(100);
    const { session } = row;
    const guests = session.guests.length ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, session.guests)) : [];
    return {
      sessionId,
      title: session.title,
      filmTitle: row.filmTitle ?? VIDEO_LABEL,
      provider: session.provider,
      url: session.url,
      onYoutube: session.onYoutube,
      hostId: session.hostId,
      guests,
      ...(await loadChannel(session.hostId)),
      staff: await loadStaff(),
      playback: session.playback,
      ice: iceServers(),
      auto: isDauerkino(sessionId),
      messages: history.reverse().map(
        ({ message, name, color }): ChatMessage => ({
          id: message.id,
          userId: message.userId,
          name,
          color,
          isHost: message.userId === session.hostId,
          text: message.text,
          at: message.createdAt.getTime(),
        }),
      ),
    };
  },
  async addMessage(sessionId, m) {
    await getDb()
      .insert(messages)
      .values({ id: m.id, sessionId, userId: m.userId, text: m.text, createdAt: new Date(m.at) });
  },
  async deleteMessage(_sessionId, id) {
    await getDb().delete(messages).where(eq(messages.id, id));
  },
  moderate: saveModeration,
  card: userCard,
  isFollower,
  async savePlayback(sessionId, playback: Playback) {
    const db = getDb();
    await db.update(watchSessions).set({ playback }).where(eq(watchSessions.id, sessionId));
    await db
      .update(watchSessions)
      .set({ startedAt: new Date(playback.at) })
      .where(and(eq(watchSessions.id, sessionId), isNull(watchSessions.startedAt)));
  },
  async saveContent(sessionId, url, onYoutube) {
    const [row] = await getDb()
      .update(watchSessions)
      .set({ url, onYoutube })
      .where(eq(watchSessions.id, sessionId))
      .returning({ filmId: watchSessions.filmId, provider: watchSessions.provider });
    // YouTube-Links bleiben an der Session, wir sammeln keine Videos.
    if (row?.filmId && isStreaming(row.provider)) await saveLink(row.filmId, row.provider, url, "host");
  },
  async saveGuests(sessionId, guests) {
    await getDb().update(watchSessions).set({ guests }).where(eq(watchSessions.id, sessionId));
  },
  async end(sessionId) {
    await getDb().update(watchSessions).set({ endedAt: new Date(), guests: [] }).where(eq(watchSessions.id, sessionId));
  },
};

const shared = globalThis as typeof globalThis & { __flickHub?: RoomHub };

/** Der Raum-Verwalter lebt im Server-Prozess und fehlt nur beim Bauen der Seite. */
export const getHub = (): RoomHub | undefined => shared.__flickHub;
export const setHub = (hub: RoomHub) => void (shared.__flickHub = hub);
