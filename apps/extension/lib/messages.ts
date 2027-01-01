import type { ClientMessage, PlayerState, RoomState, ServerMessage } from "@flickmates/shared";

/** Hintergrund an Film-Tab, Sidebar und Popup */
export type FromBackground =
  | { kind: "state"; state: RoomState; offset: number; attached: boolean; player: PlayerState }
  | { kind: "message"; message: ServerMessage }
  | { kind: "offset"; offset: number }
  | { kind: "player"; player: PlayerState }
  | { kind: "resync" }
  | { kind: "toggle" }
  | { kind: "idle" };

export type ToBackground =
  | { kind: "send"; message: ClientMessage }
  /** Wo der Film-Tab gerade steht. watching = dort läuft wirklich ein Film. */
  | { kind: "place"; url: string; watching: boolean }
  | { kind: "player"; player: PlayerState }
  | { kind: "resync" }
  | { kind: "toggle" }
  | { kind: "openFilm" }
  /** Film-Tab zurück zum Film schicken, etwa nach der Anmeldung beim Dienst. */
  | { kind: "loadFilm" }
  | { kind: "leave" };

export type PortName = "film" | "room" | "popup";

export type BridgeMessage =
  | { kind: "join"; sessionId: string; token: string }
  | { kind: "openFilm"; sessionId: string }
  | { kind: "leave" };
