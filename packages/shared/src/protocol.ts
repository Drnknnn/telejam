import type { z } from "zod";
import type { clientMessage } from "./schema";
import type { Provider } from "./links";
import type { Playback } from "./sync";

export type ClientKind = "web" | "ext";

/** none = kein Film-Tab offen, blocked = Browser verlangt erst einen Klick */
export const playerStates = ["none", "loading", "ready", "synced", "detached", "blocked"] as const;
export type PlayerState = (typeof playerStates)[number];

export const REACTIONS = ["😂", "😱", "😭", "❤️", "🔥", "🍿", "👏", "💀"] as const;

/** Rollen im Team von TeleJam. Sie gelten auf der ganzen Plattform, anders als die Mods eines Hosts. */
export const STAFF_ROLES = ["admin", "moderator"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export const STAFF_LABELS: Record<StaffRole, string> = { admin: "Admin", moderator: "Moderator" };
/** Im Chat ersetzen diese Farben die selbst gewählte. */
export const STAFF_COLORS: Record<StaffRole, string> = { admin: "#f5d565", moderator: "#6fc7a4" };

/** Wer im Raum bei wem eingreifen darf: Das Team von TeleJam steht über dem Host, der Host über seinen Mods. */
export const roomRank = (staff: StaffRole | undefined, isHost: boolean, isMod: boolean) =>
  staff === "admin" ? 4 : staff === "moderator" ? 3 : isHost ? 2 : isMod ? 1 : 0;

export interface Member {
  id: string;
  name: string;
  username: string;
  color: string;
  image: string | null;
  isHost: boolean;
  plugin: boolean;
}

/** Alle im Jam, und wie viele davon das Plugin haben */
export interface Headcount {
  all: number;
  plugin: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  color: string;
  isHost: boolean;
  text: string;
  at: number;
  /** Wartet wegen Anti-Spoiler noch, sichtbar nur für Host, Mods und Verfasser. */
  pending?: boolean;
}

/** Auswahl beim Sperren, in Minuten. null = dauerhaft */
export const BAN_LENGTHS: { minutes: number | null; label: string }[] = [
  { minutes: 10, label: "10 Min." },
  { minutes: 60, label: "1 Std." },
  { minutes: 1440, label: "24 Std." },
  { minutes: 7 * 1440, label: "7 Tage" },
  { minutes: 31 * 1440, label: "31 Tage" },
  { minutes: null, label: "Dauerhaft" },
];

export interface Ban {
  /** null = dauerhaft */
  until: number | null;
  /** Sieht auch die gesperrte Person. */
  reason: string | null;
}

/** Regeln, die für alle außer Host und Mods gelten. */
export interface ChatModes {
  /** Sekunden zwischen zwei Nachrichten, 0 = aus */
  slow: number;
  followersOnly: boolean;
  /** Anti-Spoiler: Sekunden, bis Nachrichten bei allen erscheinen, 0 = aus */
  delay: number;
}

/** Schritte für Anti-Spoiler in Sekunden */
export const DELAYS = [0, 30, 60, 90, 120, 150, 180];

/** Was das Fenster nach einem Klick auf einen Namen zeigt. */
export interface UserCard {
  id: string;
  name: string;
  username: string;
  color: string;
  image: string | null;
  createdAt: number;
  follows: boolean;
  /** Fehlt bei allen, die schon folgten, bevor das Datum gespeichert wurde. */
  followsSince: number | null;
  /** Bekommen nur Host und Mods. */
  history: {
    ban: (Ban & { by: string | null }) | null;
    messages: number;
    bans: number;
    recent: { id: string; text: string; at: number; deleted: boolean }[];
  } | null;
}

export interface Live {
  /** Verbindung, von der Ton und Bild kommen. null = Host sendet nicht. */
  conn: string | null;
  audio: boolean;
  video: boolean;
  /** Nur Demo-Hosts: Adresse einer Endlosaufnahme statt einer echten Übertragung */
  clip?: string;
}

/** So viele dürfen neben dem Host mitreden, offene Anfragen zählen mit. */
export const MAX_GUESTS = 4;

/** Jemand, den der Host in diesem Jam mitreden lässt. */
export interface Guest {
  id: string;
  name: string;
  /** Hat die Anfrage noch nicht angenommen. Das sehen nur der Host und die Person selbst. */
  asked: boolean;
}

/** Ton über Discord. Ist es eingeschaltet, ruhen Mikro und Webcam von TeleJam. */
export interface DiscordState {
  /** Eigenes Discord-Konto verbunden */
  linked: boolean;
  hostLinked: boolean;
  /** Eigener Platz auf dem Server: nicht da, in einem Sprachkanal zum Abholen oder im Raum zu diesem Jam */
  where: "away" | "waiting" | "room";
  /** Der Host ist im Raum und zu hören. */
  hostHere: boolean;
  /** Gäste, die im Raum und zu hören sind */
  guestsHere: string[];
  /** Adresse des Foyers */
  url: string;
}

export interface RoomSnapshot {
  sessionId: string;
  title: string;
  filmTitle: string;
  provider: Provider;
  url: string | null;
  /** Das YouTube-Video läuft nur auf der Seite von YouTube, also mit Plugin statt in der Lobby. */
  onYoutube: boolean;
  hostId: string;
  mods: string[];
  /** Team von TeleJam, nach Kennung */
  staff?: Record<string, StaffRole>;
  guests: Guest[];
  modes: ChatModes;
  /** Eigene Sperre in diesem Kanal */
  ban: Ban | null;
  playback: Playback;
  live: Live;
  /** Das eigene Plugin hat den Film offen und spielt dort auch die Stimme des Hosts. */
  filmTab: boolean;
  /** In großen Runden nur ein Ausschnitt: Host, Gäste und Team zuerst. Alle zählt `count`. */
  members: Member[];
  count: Headcount;
  messages: ChatMessage[];
  ice: RTCIceServer[];
  discord: DiscordState | null;
  /** Dauerkino: Das Programm läuft von selbst, es gibt keinen Host. */
  auto?: boolean;
}

export type ClientMessage = z.infer<typeof clientMessage>;

export type ServerMessage =
  | { type: "welcome"; conn: string; you: string; now: number; room: RoomSnapshot }
  | { type: "pong"; t: number; now: number }
  | { type: "members"; members: Member[]; count: Headcount }
  /** Geht nur an die eigenen anderen Verbindungen. */
  | { type: "filmTab"; open: boolean }
  /** Kommt ein zweites Mal, sobald eine wartende Nachricht für alle sichtbar ist. */
  | { type: "chat"; message: ChatMessage }
  | { type: "chat.deleted"; id: string }
  /** Alle Nachrichten einer Person verschwinden, ohne Angabe der ganze Chat. */
  | { type: "chat.cleared"; userId: string | null }
  | { type: "mods"; mods: string[] }
  | { type: "staff"; staff: Record<string, StaffRole> }
  | { type: "guests"; guests: Guest[] }
  | { type: "modes"; modes: ChatModes }
  | { type: "ban"; ban: Ban | null }
  | { type: "user.card"; card: UserCard }
  | { type: "reaction"; userId: string; emoji: string }
  | { type: "playback"; playback: Playback; origin: string | null }
  /** filmTitle fehlt, wenn der Host nur den Link zum selben Film tauscht. */
  | { type: "content"; url: string; onYoutube?: boolean; filmTitle?: string; title?: string }
  | { type: "live"; live: Live }
  | { type: "discord"; discord: DiscordState | null }
  | { type: "ended" }
  /** draft = abgelehnte Nachricht, die zurück ins Eingabefeld gehört */
  | { type: "notice"; text: string; draft?: string }
  | { type: "denied"; reason: string }
  | { type: "rtc.want"; from: string }
  | { type: "rtc.leave"; from: string }
  | { type: "rtc.signal"; from: string; data: unknown };

/** Schlüssel, die Webseite und Plugin über window.postMessage austauschen. */
export type PageToPlugin =
  | { source: "flickmates-page"; type: "detect" }
  | { source: "flickmates-page"; type: "join"; sessionId: string; token: string }
  | { source: "flickmates-page"; type: "openFilm"; sessionId: string }
  | { source: "flickmates-page"; type: "leave" };
export type PluginToPage = { source: "flickmates-plugin"; type: "installed"; version: string };
