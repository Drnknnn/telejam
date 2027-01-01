"use client";

import type { PageToPlugin, PluginToPage } from "@flickmates/shared";
import { useCallback, useEffect, useState } from "react";

const post = (message: PageToPlugin) => window.postMessage(message, location.origin);

/** Spricht mit dem Plugin, das auf dieser Seite ein kleines Skript mitlaufen lässt. */
export function usePlugin(sessionId?: string, token?: string | null) {
  const [version, setVersion] = useState<string | null>(null);
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const listen = (event: MessageEvent<PluginToPage>) => {
      if (event.source === window && event.data?.source === "flickmates-plugin") setVersion(event.data.version);
    };
    window.addEventListener("message", listen);
    post({ source: "flickmates-page", type: "detect" });
    const timer = setTimeout(() => setWaited(true), 1000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", listen);
    };
  }, []);

  useEffect(() => {
    if (version && sessionId && token) post({ source: "flickmates-page", type: "join", sessionId, token });
  }, [version, sessionId, token]);

  const leave = useCallback(() => post({ source: "flickmates-page", type: "leave" }), []);
  const openFilm = useCallback(() => {
    if (sessionId) post({ source: "flickmates-page", type: "openFilm", sessionId });
  }, [sessionId]);
  return { installed: version !== null, checked: waited || version !== null, leave, openFilm };
}
