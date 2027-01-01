"use client";

import { STAFF_LABELS, STAFF_ROLES, type StaffRole } from "@flickmates/shared";
import { useActionState, useEffect, useState, useTransition } from "react";
import { blockAction, endSessionAction, setRoleAction } from "@/app/staff-actions";
import { BLOCK_LENGTHS } from "@/lib/roles";

type Result = { ok: true } | { ok: false; error: string };

export function Problem({ result }: { result: Result | null }) {
  if (!result || result.ok) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-[#ff9ca1]">
      {result.error}
    </p>
  );
}

/** Für alles, was sich nicht zurücknehmen lässt: Erst der zweite Klick zählt. */
export function SureButton({ label, sure, action, className = "btn-quiet" }: { label: string; sure: string; action: () => Promise<Result>; className?: string }) {
  const [asked, setAsked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, start] = useTransition();
  useEffect(() => {
    if (!asked) return;
    const timer = setTimeout(() => setAsked(false), 5000);
    return () => clearTimeout(timer);
  }, [asked]);
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (!asked) return setAsked(true);
          setAsked(false);
          start(async () => setResult(await action()));
        }}
        className={`btn ${asked ? "bg-live text-white" : className}`}
      >
        {asked ? sure : label}
      </button>
      <Problem result={result} />
    </div>
  );
}

export function BlockForm({ userId }: { userId: string }) {
  const [result, action, busy] = useActionState(blockAction.bind(null, userId), null);
  return (
    <form action={action}>
      <input name="reason" required maxLength={500} aria-label="Grund" placeholder="Grund, sieht auch die Person" autoComplete="off" className="field" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <select name="days" aria-label="Dauer" defaultValue="7" className="field picker w-auto">
          {Object.entries(BLOCK_LENGTHS)
            .sort(([a], [b]) => (Number(a) || Infinity) - (Number(b) || Infinity))
            .map(([days, label]) => (
              <option key={days} value={days}>
                {label}
              </option>
            ))}
        </select>
        <button disabled={busy} className="btn bg-live text-white hover:bg-live/85">
          Konto sperren
        </button>
      </div>
      <Problem result={result} />
    </form>
  );
}

export function RoleForm({ userId, role }: { userId: string; role: StaffRole | null }) {
  const [result, action, busy] = useActionState(setRoleAction.bind(null, userId), null);
  return (
    <form action={action}>
      <div className="segment">
        {([null, ...[...STAFF_ROLES].reverse()] as const).map((r) => (
          <button key={r ?? "none"} name="role" value={r ?? "none"} disabled={busy} aria-current={r === role || undefined} className="choice">
            {r ? STAFF_LABELS[r] : "Keine Rolle"}
          </button>
        ))}
      </div>
      <Problem result={result} />
    </form>
  );
}

export function EndSession({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [result, action, busy] = useActionState(endSessionAction.bind(null, id), null);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet">
        Beenden
      </button>
    );
  return (
    <form action={action} className="w-full">
      <div className="flex gap-2">
        <input name="reason" autoFocus required maxLength={300} aria-label="Grund" placeholder="Grund, sehen alle im Jam" autoComplete="off" className="field" />
        <button disabled={busy} className="btn bg-live text-white hover:bg-live/85">
          Jam beenden
        </button>
      </div>
      <Problem result={result} />
    </form>
  );
}
