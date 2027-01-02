"use client";

import { useEffect, useRef } from "react";
import { onlyOnYoutube, type YouTubeApi } from "@/lib/youtube-media";
import { loadApi } from "../lobby/use-youtube";

export const ONLY_ON_YOUTUBE =
  "Dieses Video läuft nur direkt auf YouTube, meist wegen einer Altersbeschränkung. In einem Channel geht das nicht, in einem eigenen Jam schon.";
const BROKEN = "YouTube spielt dieses Video hier nicht ab. Bitte nimm ein anderes.";

/** Spielt das Video zum Prüfen ab. Die Länge verrät nur der Player, ohne sie gibt es keine Startzeiten. */
export function VideoPreview({ video, onLength, onProblem }: { video: string; onLength: (seconds: number) => void; onProblem: (text: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onLength);
  report.current = onLength;
  const fail = useRef(onProblem);
  fail.current = onProblem;

  useEffect(() => {
    let yt: YouTubeApi | undefined;
    let gone = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const target = document.createElement("div");
    box.current!.replaceChildren(target);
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
            onError: ({ data }: { data: number }) => fail.current(onlyOnYoutube(data) ? ONLY_ON_YOUTUBE : BROKEN),
          },
        });
      },
      () => !gone && fail.current("YouTube ist gerade nicht erreichbar."),
    );
    return () => {
      gone = true;
      clearInterval(timer);
      yt?.destroy();
    };
  }, [video]);

  return <div ref={box} className="aspect-video w-full overflow-hidden rounded-xl bg-black" />;
}
