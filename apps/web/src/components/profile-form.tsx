"use client";

import { Avatar } from "@flickmates/shared/react";
import { useState } from "react";
import { updateProfileAction } from "@/app/actions";
import type { CountryOption } from "@/lib/countries";
import { IMAGE_TYPES, shrink } from "@/lib/shrink";

const COLORS = ["#8080F7", "#B07FDC", "#F28BB2", "#FF9F6B", "#F5D565", "#7FD99A", "#6CD3E0", "#8FB8FF"];

interface Props {
  user: { name: string; bio: string | null; color: string; image: string | null; country: string; showReactions: boolean };
  /** Das Land ist nur ein Vorschlag und noch nicht gespeichert. */
  suggested: boolean;
  countries: CountryOption[];
}

export function ProfileForm({ user, suggested, countries }: Props) {
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio ?? "");
  const [color, setColor] = useState(user.color);
  const [image, setImage] = useState(user.image);
  const [savedImage, setSavedImage] = useState(user.image);
  const [country, setCountry] = useState(user.country);
  const [showReactions, setShowReactions] = useState(user.showReactions);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await updateProfileAction({ name, bio, color, image: image === savedImage ? undefined : image, country, showReactions });
    if (result.ok) setSavedImage(image);
    setStatus(result.ok ? { ok: true, text: "Gespeichert." } : { ok: false, text: result.error });
    setBusy(false);
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-8">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={name || "?"} color={color} image={image} size={88} />
        <div className="flex flex-wrap gap-2">
          <label className="btn btn-quiet has-focus-visible:outline-2 has-focus-visible:outline-lilac">
            Bild wählen
            <input
              type="file"
              accept={IMAGE_TYPES}
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  setImage(await shrink(file));
                } catch {
                  setStatus({ ok: false, text: "Dieses Bild lässt sich nicht öffnen." });
                }
              }}
            />
          </label>
          {image && (
            <button type="button" onClick={() => setImage(null)} className="btn btn-quiet">
              Bild entfernen
            </button>
          )}
        </div>
      </div>
      <div>
        <label htmlFor="name" className="mb-2 block font-semibold">
          Anzeigename
        </label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} className="field" />
      </div>
      <div>
        <label htmlFor="bio" className="mb-2 block font-semibold">
          Über dich
        </label>
        <textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={300} className="field" />
      </div>
      <div>
        <label htmlFor="country" className="mb-2 block font-semibold">
          Land
        </label>
        <select id="country" value={country} onChange={(e) => setCountry(e.target.value)} aria-describedby="country-hint" className="field picker scroll-mt-24">
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
        <p id="country-hint" className="mt-1.5 text-sm text-muted">
          {suggested && "Automatisch vorgeschlagen, bis du speicherst. "}Netflix und Prime Video zeigen je nach Land andere
          Filme. Danach richtet sich, was wir dir als verfügbar anzeigen. Andere sehen dein Land nicht.
        </p>
      </div>
      <fieldset>
        <legend className="mb-2 font-semibold">Farbe im Chat</legend>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <label key={c} className="cursor-pointer rounded-full p-1 has-checked:ring-2 has-checked:ring-white has-focus-visible:outline-2 has-focus-visible:outline-lilac">
              <input type="radio" name="color" aria-label={c} checked={color.toLowerCase() === c.toLowerCase()} onChange={() => setColor(c)} className="sr-only" />
              <span className="block size-8 rounded-full" style={{ background: c }} />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">Schwebende Reaktionen</legend>
        <div className="segment">
          {[true, false].map((show) => (
            <label key={String(show)} className="choice">
              <input type="radio" name="reactions" checked={showReactions === show} onChange={() => setShowReactions(show)} className="sr-only" />
              {show ? "Sichtbar" : "Unsichtbar"}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-sm text-muted">Emojis, die während des Films aufsteigen. Selbst reagieren kannst du immer.</p>
      </fieldset>
      <div className="flex items-center gap-4">
        <button disabled={busy} className="btn btn-primary px-6">
          Speichern
        </button>
        {status && (
          <p role="status" className={status.ok ? "text-muted" : "text-[#ff9ca1]"}>
            {status.text}
          </p>
        )}
      </div>
    </form>
  );
}
