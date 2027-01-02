"use client";

import { SyncController, parseFilmLink, type PlayerState } from "@flickmates/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { YouTubeMedia, type YouTubeApi } from "@/lib/youtube-media";
import type { RoomHandle } from "./use-room";

interface YouTubeNamespace {
  Player: new (target: HTMLElement, options: object) => YouTubeApi;
}
declare global {
  interface Window {
    YT?: YouTubeNamespace & { loaded?: number };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<YouTubeNamespace> | undefined;
export function loadApi() {
  if (window.YT?.loaded) return Promise.resolve(window.YT);
  api ??= new Promise<YouTubeNamespace>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = undefined;
      script.remove();
      reject(new Error("YouTube ist nicht erreichbar"));
    };
    document.head.append(script);
  });
  return api;
}

/** Spielt den Film in der Lobby ab und hält ihn auf der gemeinsamen Stelle. Ohne YouTube-Link passiert nichts. */
export function useYouTube(handle: RoomHandle, enabled: boolean, isHost: boolean) {
  const { state, send, serverNow, subscribe } = handle;
  const box = useRef<HTMLDivElement>(null);
  const controller = useRef<SyncController<YouTubeMedia> | null>(null);
  const latest = useRef(state);
  latest.current = state;
  const [player, setPlayer] = useState<PlayerState>("loading");
  const [broken, setBroken] = useState(false);
  const { conn, over } = state;
  const link = state.room?.url ? parseFilmLink(state.room.url) : null;
  const videoId = enabled && !over && link?.provider === "youtube" ? link.contentId : null;

  useEffect(() => {
    if (!videoId || !box.current) return;
    let gone = false;
    let media: YouTubeMedia | undefined;
    let sync: SyncController<YouTubeMedia> | undefined;
    let yt: YouTubeApi | undefined;
    const target = document.createElement("div");
    box.current.replaceChildren(target);
    setPlayer("loading");
    setBroken(false);

    const start = () => {
      if (gone || !yt) return;
      const current = (media = new YouTubeMedia(yt, videoId, isHost));
      sync = new SyncController<YouTubeMedia>({ video: () => current, seek: (video, seconds) => video.seek(seconds) }, isHost, {
        serverNow,
        report: (playing, position, beat) => send({ type: "host.playback", playing, position, at: serverNow(), beat }),
        onState: setPlayer,
      });
      controller.current = sync;
      if (latest.current.room) sync.update(latest.current.room.playback);
    };
    loadApi().then(
      (YT) => {
        if (gone) return;
        yt = new YT.Player(target, {
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          videoId,
          // Ohne eigenen Vollbild-Knopf, denn der würde Chat und Webcam verdecken.
          playerVars: { playsinline: 1, rel: 0, fs: 0 },
          events: {
            onReady: start,
            onStateChange: () => media?.check(),
            onAutoplayBlocked: () => media?.block(),
            onError: () => setBroken(true),
          },
        });
      },
      () => !gone && setBroken(true),
    );
    const unsubscribe = subscribe((message) => {
      if (message.type === "welcome") sync?.update(message.room.playback);
      if (message.type === "playback") sync?.update(message.playback, message.origin === latest.current.conn);
    });
    return () => {
      gone = true;
      unsubscribe();
      sync?.destroy();
      controller.current = null;
      if (media) media.destroy();
      else yt?.destroy();
    };
  }, [videoId, isHost, send, serverNow, subscribe]);

  const resync = useCallback(() => controller.current?.resync(), []);
  return { box, player, broken: broken && enabled, resync };
}
