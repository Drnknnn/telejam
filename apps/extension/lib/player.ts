import type { FilmPlayer, SyncMedia } from "@flickmates/shared";
import { YouTubePageMedia } from "./youtube-page";

/** Ein Player auf der Seite eines Filmdienstes. */
export interface PagePlayer extends FilmPlayer<SyncMedia> {
  /** Ist gerade ein Film zu sehen? Fasst nichts an. */
  watching(): boolean;
  /** Führt diese Person den Film für alle? */
  setHost(isHost: boolean): void;
  /** Zusätzliche Regeln, damit der Player neben der Sidebar den ganzen Platz bekommt */
  css: string;
  destroy(): void;
}

const usable = (v: HTMLVideoElement) => Number.isFinite(v.duration) && v.duration > 60 && v.readyState > 0;
const nothing = () => {};

/** Springt über den Player der Seite, siehe page.content.ts. Netflix bricht ab, wenn man currentTime direkt setzt. */
const seekOnPage = (seconds: number) =>
  void window.dispatchEvent(new CustomEvent("flickmates:seek", { detail: Math.round(seconds * 1000) }));

export const isYouTube = (host: string) => host === "www.youtube.com";

export function filmPlayer(host: string): PagePlayer {
  if (isYouTube(host)) return youtubePlayer();
  const netflix = host.endsWith("netflix.com");
  const video = netflix
    ? () => (location.pathname.startsWith("/watch") ? ([...document.querySelectorAll("video")].find(usable) ?? null) : null)
    : () =>
        [...document.querySelectorAll("video")]
          .filter(usable)
          .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] ?? null;
  return {
    video,
    watching: () => video() !== null,
    seek: netflix
      ? (_video, seconds) => seekOnPage(seconds)
      : (media, seconds) => void ((media as HTMLVideoElement).currentTime = seconds),
    setHost: nothing,
    css: "",
    destroy: nothing,
  };
}

function youtubePlayer(): PagePlayer {
  let isHost = false;
  let media: { video: HTMLVideoElement; page: YouTubePageMedia } | null = null;
  const find = () => {
    const video = location.pathname === "/watch" ? document.querySelector<HTMLVideoElement>("#movie_player video") : null;
    return video && video.readyState > 0 ? video : null;
  };
  const adShowing = () => Boolean(document.querySelector("#movie_player.ad-showing, #movie_player.ad-interrupting"));
  // Beim Wechsel zur Werbung ist das Video kurz leer. Der Film ist dann noch derselbe.
  const between = () => location.pathname === "/watch" && Boolean(media?.video.isConnected);
  const drop = () => {
    media?.page.destroy();
    media = null;
  };
  return {
    video() {
      const video = find();
      if (!video) return media && between() ? media.page : null;
      if (media?.video !== video) {
        drop();
        media = { video, page: new YouTubePageMedia(video, adShowing, () => isHost, seekOnPage) };
      }
      return media.page;
    },
    watching: () => find() !== null || between(),
    seek: (page, seconds) => (page as YouTubePageMedia).seek(seconds),
    setHost: (next) => void (isHost = next),
    // YouTube rechnet die Größe des Bildes selbst aus und kennt die Sidebar nicht. Der Rest der Seite läge sonst über dem Film.
    css: `body{visibility:hidden!important}
#movie_player{visibility:visible!important;position:fixed!important;inset:0!important;margin:0!important;width:100%!important;height:100%!important;z-index:2147483000!important;background:#000!important}
#movie_player .html5-video-container{width:100%!important;height:100%!important}
#movie_player video{inset:0!important;width:100%!important;height:100%!important;object-fit:contain!important}`,
    destroy: drop,
  };
}
