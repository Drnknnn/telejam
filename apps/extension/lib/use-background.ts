import { EMPTY_ROOM, reduceRoom, type ClientMessage, type PlayerState, type RoomState, type ServerMessage } from "@flickmates/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FromBackground, PortName, ToBackground } from "./messages";

type Listener = (message: ServerMessage) => void;

/** Raum-Zustand aus dem Hintergrund, für Sidebar und Popup. */
export function useBackground(name: PortName) {
  const [state, setState] = useState<RoomState | null>(null);
  const [player, setPlayer] = useState<PlayerState>("none");
  const port = useRef<ReturnType<typeof browser.runtime.connect> | null>(null);
  const offset = useRef(0);
  const listeners = useRef(new Set<Listener>());

  useEffect(() => {
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      const current = browser.runtime.connect({ name });
      port.current = current;
      current.onMessage.addListener((message: FromBackground) => {
        if (message.kind === "state") {
          offset.current = message.offset;
          setState(message.state);
          setPlayer(message.player);
        } else if (message.kind === "message") {
          setState((s) => reduceRoom(s ?? EMPTY_ROOM, message.message));
          for (const listener of listeners.current) listener(message.message);
        } else if (message.kind === "offset") offset.current = message.offset;
        else if (message.kind === "player") setPlayer(message.player);
        else if (message.kind === "idle") setState(null);
      });
      current.onDisconnect.addListener(() => setTimeout(connect, 500));
    };
    connect();
    return () => {
      stopped = true;
      port.current?.disconnect();
    };
  }, [name]);

  const post = useCallback((message: ToBackground) => port.current?.postMessage(message), []);
  const send = useCallback((message: ClientMessage) => post({ kind: "send", message }), [post]);
  const serverNow = useCallback(() => Date.now() + offset.current, []);
  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);
  return { state, player, post, send, serverNow, subscribe };
}
