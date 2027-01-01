import { kofiUrl } from "@/server/env";

/** Der offizielle Ko-fi-Button. Das Bild liegt bei uns, damit vor dem Klick keine Daten an Ko-fi gehen. */
export function KofiButton() {
  const url = kofiUrl();
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-block shrink-0 transition-opacity hover:opacity-85">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/kofi.png" alt="Auf Ko-fi unterstützen: Buy me a coffee" width={143} height={36} />
    </a>
  );
}
