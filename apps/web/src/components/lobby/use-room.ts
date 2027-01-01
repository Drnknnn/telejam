"use client";

import { EMPTY_ROOM, RoomSocket, reduceRoom, type ClientMessage, type RoomState, type ServerMessage } from "@flickmates/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { roomTokenAction } from "@/app/actions";

type Listener = (message: ServerMessage) => void;

export function useRoom(sessionId: string) {
  const [state, setState] = useState<RoomState>(EMPTY_ROOM);
  const [token, setToken] = useState<string | null>(null);
  const socket = useRef<RoomSocket | null>(null);
  const listeners = useRef(new Set<Listener>());

  useEffect(() => {
    let active = true;
    const current = new RoomSocket({
      url: `${location.origin.replace(/^http/, "ws")}/ws`,
      client: "web",
      token: async () => {
        const result = await roomTokenAction(sessionId);
        if (!result.ok) {
          if (active) setState((s) => ({ ...s, over: "denied" }));
          throw new Error(result.error);
        }
        if (active) setToken(result.token);
        return result.token;
      },
      onMessage: (message) => {
        if (!active) return;
        setState((s) => reduceRoom(s, message));
        for (const listener of listeners.current) listener(message);
      },
      onConnection: (connection) => active && setState((s) => ({ ...s, connection })),
    });
    socket.current = current;
    return () => {
      active = false;
      current.close();
    };
  }, [sessionId]);

  const send = useCallback((message: ClientMessage) => socket.current?.send(message) ?? false, []);
  const serverNow = useCallback(() => socket.current?.clock.now() ?? Date.now(), []);
  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);

  return { state, token, send, serverNow, subscribe };
}

export type RoomHandle = ReturnType<typeof useRoom>;
