"use client";

import { useActionState } from "react";
import { decideReportAction } from "@/app/staff-actions";
import type { ReportDecision } from "@/lib/reports";

const BUTTONS: Record<ReportDecision, string> = {
  none: "Kein Verstoß",
  messages: "Nachrichten löschen",
  session: "Jam entfernen",
  block: "Konto sperren",
};

export function DecideReport({ id, options }: { id: number; options: ReportDecision[] }) {
  const [result, action, busy] = useActionState(decideReportAction, null);
  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="id" value={id} />
      <input name="note" maxLength={500} aria-label="Begründung" placeholder="Begründung, sehen beide Seiten" className="field text-sm" />
      {result && !result.ok && (
        <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
          {result.error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} name="decision" value={o} disabled={busy} className="btn btn-quiet">
            {BUTTONS[o]}
          </button>
        ))}
      </div>
    </form>
  );
}
