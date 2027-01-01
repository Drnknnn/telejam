"use client";

import { useActionState } from "react";
import { addModAction } from "@/app/actions";

export function AddMod() {
  const [result, action, busy] = useActionState(addModAction, null);
  return (
    <form action={action}>
      <div className="flex gap-2">
        <input name="username" required maxLength={40} autoComplete="off" autoCapitalize="none" aria-label="Nutzername" placeholder="Nutzername" className="field" />
        <button disabled={busy} className="btn btn-primary">
          Hinzufügen
        </button>
      </div>
      {result && !result.ok && (
        <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
          {result.error}
        </p>
      )}
    </form>
  );
}
