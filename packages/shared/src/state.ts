import type { RoomSnapshot, ServerMessage, UserCard } from "./protocol";
import type { Connection } from "./socket";

export interface FloatingReaction {
  key: number;
  emoji: string;
  /** Position von links in Prozent */
  left: number;
}

export interface RoomState {
  connection: Connection;
  conn: string | null;
  you: string | null;
  room: RoomSnapshot | null;
  reactions: FloatingReaction[];
  notice: { key: number; text: string; draft?: string } | null;
  /** Zuletzt geladene Infos zu einer Person im Chat */
  card: UserCard | null;
  over: "ended" | "denied" | null;
}

export const EMPTY_ROOM: RoomState = {
  connection: "connecting",
  conn: null,
  you: null,
  room: null,
  reactions: [],
  notice: null,
  card: null,
  over: null,
};

let counter = 0;

export function reduceRoom(state: RoomState, message: ServerMessage): RoomState {
  if (message.type === "welcome")
    return { ...state, connection: "open", conn: message.conn, you: message.you, room: message.room, over: null };
  if (message.type === "ended") return { ...state, over: "ended" };
  if (message.type === "denied") return { ...state, over: "denied" };
  if (message.type === "notice") return { ...state, notice: { key: ++counter, text: message.text, draft: message.draft } };
  if (message.type === "user.card") return { ...state, card: message.card };
  const { room } = state;
  if (!room) return state;

  switch (message.type) {
    case "members":
      return { ...state, room: { ...room, members: message.members, count: message.count } };
    case "filmTab":
      return { ...state, room: { ...room, filmTab: message.open } };
    case "chat": {
      const next = message.message;
      const messages = room.messages.some((m) => m.id === next.id)
        ? room.messages.map((m) => (m.id === next.id ? next : m))
        : [...room.messages, next].slice(-200);
      return { ...state, room: { ...room, messages } };
    }
    case "chat.deleted":
      return { ...state, room: { ...room, messages: room.messages.filter((m) => m.id !== message.id) } };
    case "chat.cleared":
      return {
        ...state,
        room: { ...room, messages: message.userId ? room.messages.filter((m) => m.userId !== message.userId) : [] },
      };
    case "mods":
      return { ...state, room: { ...room, mods: message.mods } };
    case "staff":
      return { ...state, room: { ...room, staff: message.staff } };
    case "guests":
      return { ...state, room: { ...room, guests: message.guests } };
    case "modes":
      return { ...state, room: { ...room, modes: message.modes } };
    case "ban":
      return { ...state, room: { ...room, ban: message.ban } };
    case "playback":
      return { ...state, room: { ...room, playback: message.playback } };
    case "content":
      return { ...state, room: { ...room, url: message.url, onYoutube: message.onYoutube ?? false, filmTitle: message.filmTitle ?? room.filmTitle, title: message.title ?? room.title } };
    case "live":
      return { ...state, room: { ...room, live: message.live } };
    case "discord":
      return { ...state, room: { ...room, discord: message.discord } };
    case "reaction":
      return {
        ...state,
        reactions: [...state.reactions, { key: ++counter, emoji: message.emoji, left: Math.random() * 100 }].slice(-24),
      };
    default:
      return state;
  }
}
