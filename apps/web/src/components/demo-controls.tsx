"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { demoDataAction } from "@/app/actions";

export function DemoControls({ filled, loggedIn }: { filled: boolean; loggedIn: boolean }) {
  const [result, action, busy] = useActionState(demoDataAction, null);
  return (
    <form action={action} className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <button name="do" value="seed" disabled={busy} className="btn btn-primary px-6 py-3 text-base">
          {busy && <Loader2 className="size-4 animate-spin" />}
          {filled ? "Testdaten auffrischen" : "Testdaten anlegen"}
        </button>
        {filled && loggedIn && (
          <button name="do" value="mod" disabled={busy} className="btn btn-quiet px-6 py-3 text-base">
            Mich zum Mod machen
          </button>
        )}
        {filled && (
          <button name="do" value="remove" disabled={busy} className="btn btn-quiet px-6 py-3 text-base">
            Testdaten entfernen
          </button>
        )}
      </div>
      <p role="status" className={result && !result.ok ? "text-[#ff9ca1]" : "text-muted"}>
        {busy ? "Einen Moment …" : result ? (result.ok ? result.message : result.error) : ""}
      </p>
    </form>
  );
}
