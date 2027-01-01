"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setBusy(true);
    setError("");
    const result = await authClient.deleteUser({ password });
    // Komplett neu laden, damit nichts vom alten Konto stehen bleibt.
    if (!result.error) return window.location.assign("/");
    setError(result.error.code === "INVALID_PASSWORD" ? "Das Passwort stimmt nicht." : "Das hat nicht geklappt. Versuch es noch einmal.");
    setBusy(false);
  }

  return (
    <section id="loeschen" className="mt-14 scroll-mt-24 border-t border-line pt-8">
      <h2 className="font-semibold">Konto löschen</h2>
      <p className="mt-1.5 text-sm text-muted">
        Entfernt sofort und endgültig dein Profil, deine Jams samt Chat und alle deine Nachrichten. Rückgängig machen geht nicht.
      </p>
      {open ? (
        <form method="post" onSubmit={submit} className="mt-4">
          <label htmlFor="delete-password" className="mb-1.5 block text-sm font-semibold">
            Passwort zur Bestätigung
          </label>
          <input id="delete-password" name="password" type="password" required autoFocus autoComplete="current-password" className="field" />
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
  );
}
