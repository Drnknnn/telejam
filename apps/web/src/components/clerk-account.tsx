"use client";

import { useClerk } from "@clerk/nextjs";
import { useState } from "react";
import { deleteAccountAction } from "@/app/actions";

// Name und Bild pflegt man bei uns, und beim Löschen müssen auch unsere Daten weg. Deshalb zeigt Clerk diese Teile nicht.
const hidden = { display: "none" };
const elements = { profileSection__profile: hidden, profileSection__username: hidden, profileSection__danger: hidden };

export function ClerkAccount({ username }: { username: string }) {
  const { openUserProfile, signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get("username") ?? "");
    setBusy(true);
    setError("");
    const result = await deleteAccountAction(typed).catch(() => ({ ok: false, error: "Das hat nicht geklappt. Versuch es noch einmal." }) as const);
    if (result.ok) {
      await signOut().catch(() => {});
      // Komplett neu laden, damit nichts vom alten Konto stehen bleibt.
      return window.location.assign("/");
    }
    setError(result.error);
    setBusy(false);
  }

  return (
    <>
      <section className="mt-14 border-t border-line pt-8">
        <h2 className="font-semibold">Anmeldung</h2>
        <p className="mt-1.5 text-sm text-muted">E-Mail-Adresse, Passwort und angemeldete Geräte.</p>
        <button type="button" onClick={() => openUserProfile({ appearance: { elements } })} className="btn btn-quiet mt-4">
          Anmeldung verwalten
        </button>
      </section>
      <section id="loeschen" className="mt-14 scroll-mt-24 border-t border-line pt-8">
        <h2 className="font-semibold">Konto löschen</h2>
        <p className="mt-1.5 text-sm text-muted">
          Entfernt sofort und endgültig dein Profil, deine Jams samt Chat und alle deine Nachrichten. Rückgängig machen geht nicht.
        </p>
        {open ? (
          <form method="post" onSubmit={submit} className="mt-4">
            <label htmlFor="delete-name" className="mb-1.5 block text-sm font-semibold">
              Tippe zur Bestätigung „{username}“ ein
            </label>
            <input id="delete-name" name="username" required autoFocus autoComplete="off" autoCapitalize="none" className="field" />
            {error && (
              <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
                {error}
              </p>
            )}
            <div className="mt-4 flex gap-3">
              <button disabled={busy} className="btn bg-live text-white hover:brightness-110">
                Endgültig löschen
              </button>
              <button type="button" onClick={() => setOpen(false)} className="btn btn-quiet">
                Abbrechen
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet mt-4">
            Konto löschen
          </button>
        )}
      </section>
    </>
  );
}
