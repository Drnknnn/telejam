import Image from "next/image";
import { isVideoCover } from "@/lib/video";
import { VideoCover } from "./video-cover";

const PAIRS = [
  ["#382a77", "#150038"],
  ["#5b54b5", "#1a1140"],
  ["#3b55db", "#12123a"],
  ["#7a4aa3", "#1c0a33"],
  ["#2b3a9e", "#1d0b3d"],
] as const;

interface Film {
  title: string;
  poster: string | null;
  backdrop: string | null;
}

/** Filmbild. Ohne Bild entsteht ein gesetztes Plakat aus dem Titel. */
export function FilmArt({
  film,
  kind,
  sizes,
  priority,
  showTitle = true,
}: {
  film: Film;
  kind: "poster" | "backdrop";
  sizes: string;
  priority?: boolean;
  showTitle?: boolean;
}) {
  const src = kind === "poster" ? film.poster : (film.backdrop ?? film.poster);
  if (src && isVideoCover(src)) return <VideoCover src={src} kind={kind} sizes={sizes} priority={priority} />;
  if (src) return <Image src={src} alt="" fill sizes={sizes} priority={priority} className="object-cover" />;
  const hash = [...film.title].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const [from, to] = PAIRS[hash % PAIRS.length]!;
  return (
    <div
      aria-hidden
      className="@container absolute inset-0 flex items-end overflow-hidden"
      style={{ background: `radial-gradient(120% 90% at 80% 10%, ${from}, ${to})` }}
    >
      {showTitle && (
        <span className="display p-[6cqw] text-[13cqw] break-words text-white/85 hyphens-auto">{film.title}</span>
      )}
    </div>
  );
}
