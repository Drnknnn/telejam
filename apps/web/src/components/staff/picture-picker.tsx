"use client";

import { Avatar } from "@flickmates/shared/react";
import { useState } from "react";
import { CINEMA_ICONS, iconPath, pictureOf, type CinemaIcon } from "@/lib/dauerkino";
import { IMAGE_TYPES, shrink } from "@/lib/shrink";

const ICONS = Object.keys(CINEMA_ICONS) as CinemaIcon[];
const isOwn = (image: string) => !ICONS.some((icon) => iconPath(icon) === image);

interface Props {
  name: string;
  /** Adresse eines Zeichens, des gespeicherten Bilds oder ein frisch gewähltes Bild als Daten */
  image: string;
  onPick: (image: string) => void;
}

/** Bild eines Raums: eigenes hochladen oder ein fertiges Zeichen nehmen */
export function PicturePicker({ name, image, onPick }: Props) {
  const [own, setOwn] = useState(isOwn(image) ? image : null);
  const [error, setError] = useState("");
  const choices = [...ICONS.map((icon) => ({ src: iconPath(icon), label: CINEMA_ICONS[icon].label })), ...(own ? [{ src: own, label: "Eigenes Bild" }] : [])];

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const next = await shrink(file);
      if (!pictureOf(next)) throw new Error();
      setOwn(next);
      onPick(next);
    } catch {
      setError("Dieses Bild lässt sich nicht öffnen. Nimm ein PNG, JPG oder WebP.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <Avatar name={name || "?"} color="#27262e" image={image} size={88} />
      <div className="min-w-0 flex-1 basis-64 space-y-3">
        <label className="btn btn-quiet has-focus-visible:outline-2 has-focus-visible:outline-lilac">
          Eigenes Bild hochladen
          <input
            type="file"
            accept={IMAGE_TYPES}
            className="sr-only"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              // Sonst löst dieselbe Datei beim zweiten Mal nichts aus.
              e.target.value = "";
            }}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-[#ff9ca1]">
            {error}
          </p>
        )}
        <div role="group" aria-label="Bild" className="flex flex-wrap gap-2.5">
          {choices.map(({ src, label }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={src === image}
              onClick={() => onPick(src)}
              className="cursor-pointer overflow-hidden rounded-full opacity-60 ring-offset-3 ring-offset-night transition-opacity hover:opacity-100 aria-pressed:opacity-100 aria-pressed:ring-2 aria-pressed:ring-lilac"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" width={36} height={36} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
