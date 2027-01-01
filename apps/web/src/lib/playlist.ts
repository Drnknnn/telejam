import type { FoundVideo } from "@/server/match";
import { loadApi } from "@/components/lobby/use-youtube";
import type { YouTubeApi } from "./youtube-media";

const STEP = 100;
const LIST_TIMEOUT = 12_000;
const VIDEO_TIMEOUT = 5_000;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function until<T>(read: () => T | null | undefined | false, limit: number, signal: AbortSignal): Promise<T | null> {
  for (let passed = 0; passed < limit && !signal.aborted; passed += STEP) {
    const value = read();
    if (value) return value;
    await wait(STEP);
  }
  return null;
}

/**
 * Liest eine Playlist mit dem offiziellen Player aus, das geht ohne Schlüssel. YouTube nennt dabei höchstens 200 Videos.
 * Titel und Länge verrät der Player erst, wenn ein Video bereitliegt. Nicht abspielbare Videos haben die Länge 0.
 */
export async function readPlaylist(
  box: HTMLElement,
  list: string,
  signal: AbortSignal,
  { skip, onList, onVideo }: { skip: string[]; onList: (count: number) => void; onVideo: (video: FoundVideo) => void },
) {
  const YT = await loadApi();
  if (signal.aborted) return;
  const target = document.createElement("div");
  box.replaceChildren(target);
  let failed = false;
  const yt = await new Promise<YouTubeApi>((resolve) => {
    const player = new YT.Player(target, {
      host: "https://www.youtube-nocookie.com",
      width: "100%",
      height: "100%",
      playerVars: { listType: "playlist", list, playsinline: 1 },
      events: { onReady: () => resolve(player), onError: () => (failed = true) },
    });
  });
  try {
    const all = await until(() => (yt.getPlaylist()?.length ? yt.getPlaylist() : null), LIST_TIMEOUT, signal);
    if (signal.aborted) return;
    if (!all) throw new Error("Diese Playlist ist leer, privat oder es gibt sie nicht.");
    const videos = [...new Set(all)].filter((video) => !skip.includes(video));
    onList(videos.length);
    for (const video of videos) {
      failed = false;
      yt.cueVideoById({ videoId: video, startSeconds: 0 });
      const ready = () => yt.getVideoData()?.video_id === video && yt.getDuration() > 0;
      await until(() => ready() || failed, VIDEO_TIMEOUT, signal);
      if (signal.aborted) return;
      const known = yt.getVideoData();
      onVideo({ video, title: (known?.video_id === video && known.title) || "", seconds: ready() ? Math.round(yt.getDuration()) : 0 });
    }
  } finally {
    yt.destroy();
  }
}
