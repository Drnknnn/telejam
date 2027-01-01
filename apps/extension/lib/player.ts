import type { FilmPlayer } from "@flickmates/shared";

const usable = (v: HTMLVideoElement) => Number.isFinite(v.duration) && v.duration > 60 && v.readyState > 0;

export function filmPlayer(host: string): FilmPlayer<HTMLVideoElement> {
  if (host.endsWith("netflix.com"))
    return {
      video: () =>
        location.pathname.startsWith("/watch") ? ([...document.querySelectorAll("video")].find(usable) ?? null) : null,
      // Netflix bricht ab, wenn currentTime direkt gesetzt wird. netflix.content.ts springt über den eigenen Player.
      seek: (_video, seconds) =>
        void window.dispatchEvent(new CustomEvent("flickmates:seek", { detail: Math.round(seconds * 1000) })),
    };
  return {
    video: () =>
      [...document.querySelectorAll("video")]
        .filter(usable)
        .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] ?? null,
    seek: (video, seconds) => void (video.currentTime = seconds),
  };
}
