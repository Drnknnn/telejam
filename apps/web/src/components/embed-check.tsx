"use client";

import { useEffect, useRef } from "react";
import { onlyOnYoutube, type YouTubeApi } from "@/lib/youtube-media";
import { loadApi } from "./lobby/use-youtube";

/** So lange warten wir auf YouTube. Ohne Antwort gilt das Video als abspielbar, die Lobby merkt es dann zum Start. */
const TIMEOUT = 8000;

/**
 * Lädt das Video unsichtbar in den YouTube-Player und meldet, ob es nur auf der Seite von YouTube läuft.
 * Eine Altersbeschränkung verrät YouTube ohne Schlüssel nur auf diesem Weg.
 */
export function EmbedCheck({ video, onResult }: { video: string; onResult: (onYoutube: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onResult);
  report.current = onResult;

  useEffect(() => {
    let yt: YouTubeApi | undefined;
    let done = false;
    const finish = (onYoutube: boolean) => {
      if (done) return;
      done = true;
      report.current(onYoutube);
    };
    const target = document.createElement("div");
    box.current!.replaceChildren(target);
    const timeout = setTimeout(() => finish(false), TIMEOUT);
    const poll = setInterval(() => yt?.getDuration?.() && finish(false), 300);
    loadApi().then(
      (YT) => {
        if (done) return;
        yt = new YT.Player(target, {
          host: "https://www.youtube-nocookie.com",
          width: 320,
          height: 180,
          videoId: video,
          playerVars: { playsinline: 1, rel: 0 },
          events: { onError: ({ data }: { data: number }) => finish(onlyOnYoutube(data)) },
        });
      },
      () => finish(false),
    );
    return () => {
      done = true;
      clearTimeout(timeout);
      clearInterval(poll);
      yt?.destroy?.();
    };
  }, [video]);

  return <div ref={box} aria-hidden inert className="pointer-events-none fixed top-0 -left-[400px] h-[180px] w-[320px] overflow-hidden" />;
}
