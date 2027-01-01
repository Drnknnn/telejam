"use client";

import { useEffect, useRef, useState } from "react";
import type { YouTubeApi } from "@/lib/youtube-media";
import { loadApi } from "../lobby/use-youtube";

/** Spielt das Video zum Prüfen ab. Die Länge verrät nur der Player, ohne sie gibt es keine Startzeiten. */
export function VideoPreview({ video, onLength }: { video: string; onLength: (seconds: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onLength);
  report.current = onLength;
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    let yt: YouTubeApi | undefined;
    let gone = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const target = document.createElement("div");
    box.current!.replaceChildren(target);
    setBroken(false);
    loadApi().then(
      (YT) => {
        if (gone) return;
        yt = new YT.Player(target, {
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          videoId: video,
          playerVars: { playsinline: 1, rel: 0 },
          events: {
            onReady: () => {
              timer = setInterval(() => {
                const seconds = Math.round(yt!.getDuration());
                if (!seconds) return;
                clearInterval(timer);
                report.current(seconds);
              }, 300);
            },
            onError: () => setBroken(true),
          },
        });
      },
      () => !gone && setBroken(true),
    );
    return () => {
      gone = true;
      clearInterval(timer);
      yt?.destroy();
    };
  }, [video]);

  return (
    <div>
      <div ref={box} className="aspect-video w-full overflow-hidden rounded-xl bg-black" />
      {broken && (
        <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
          YouTube spielt dieses Video hier nicht ab. Bitte nimm ein anderes.
        </p>
      )}
    </div>
  );
}
