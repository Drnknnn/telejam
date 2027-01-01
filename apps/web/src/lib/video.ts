import { parseFilmLink } from "@flickmates/shared";

/** Steht überall dort, wo sonst der Filmtitel steht, wenn eine Session nur ein YouTube-Video zeigt. */
export const VIDEO_LABEL = "YouTube-Video";

const IMAGES = "https://i.ytimg.com/vi/";
export const isVideoCover = (src: string) => src.startsWith(IMAGES);

/** Vorschaubild von YouTube in der besten Größe. Nicht jedes Video hat sie, siehe VideoCover. */
export function videoCover(url: string | null): string | null {
  const link = url ? parseFilmLink(url) : null;
  return link?.provider === "youtube" ? `${IMAGES}${link.contentId}/maxresdefault.jpg` : null;
}

/** Diese Größen gibt es immer. Die für breite Flächen hat schwarze Balken, die der 16:9-Ausschnitt verdeckt. */
export const smallCover = (src: string, kind: "poster" | "backdrop") =>
  src.replace("maxresdefault", kind === "poster" ? "mqdefault" : "hqdefault");
