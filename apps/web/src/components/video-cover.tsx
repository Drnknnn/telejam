"use client";

import Image from "next/image";
import { useState } from "react";
import { smallCover } from "@/lib/video";

interface Props {
  src: string;
  kind: "poster" | "backdrop";
  sizes: string;
  priority?: boolean;
}

/** Vorschaubild eines YouTube-Videos. Fehlt die große Fassung, springt die kleine ein. */
export function VideoCover({ src, kind, sizes, priority }: Props) {
  const [missing, setMissing] = useState<string | null>(null);
  return (
    <Image
      src={missing === src ? smallCover(src, kind) : src}
      onError={() => setMissing(src)}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
      className="object-cover"
    />
  );
}
