import { PROVIDER_NAMES, type Provider } from "@flickmates/shared";
import { Play } from "lucide-react";
import Image from "next/image";

/** Die Symbole der Dienste, wie TMDB sie zu den Verfügbarkeiten liefert. Der Demo-Player bekommt ein eigenes. */
const LOGOS: Partial<Record<Provider, string>> = {
  netflix: "https://image.tmdb.org/t/p/w154/gkBLKY6aHLKHmlyUlZW21l6hW4X.png",
  prime: "https://image.tmdb.org/t/p/w154/hZcSuXWwGHuXFqlxbDa4Vg4ry3S.png",
  youtube: "https://image.tmdb.org/t/p/w154/azVokk6IrHkDzb0HdxP8Hv2UdRL.png",
};

/** Logo statt Name. Der Name bleibt als Tooltip und für Screenreader erhalten. */
export function ProviderLogo({ provider, size = 24 }: { provider: Provider; size?: number }) {
  const name = PROVIDER_NAMES[provider];
  const src = LOGOS[provider];
  if (!src)
    return (
      <span
        role="img"
        aria-label={name}
        title={name}
        className="inline-grid shrink-0 place-items-center rounded-[22%] bg-violet align-middle text-white ring-1 ring-white/20"
        style={{ width: size, height: size }}
      >
        <Play aria-hidden fill="currentColor" style={{ width: size * 0.5, height: size * 0.5 }} />
      </span>
    );
  return (
    <Image
      src={src}
      alt={name}
      title={name}
      width={size}
      height={size}
      className="inline-block shrink-0 rounded-[22%] align-middle ring-1 ring-white/20"
      style={{ width: size, height: size }}
    />
  );
}
