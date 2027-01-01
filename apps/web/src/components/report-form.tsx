"use client";

import { useActionState } from "react";
import { reportAction } from "@/app/actions";
import { REPORT_CATEGORIES } from "@/lib/reports";

interface Props {
  /** Fehlt, wenn jemand die Seite direkt öffnet. */
  target: { subject: string; username?: string; sessionId?: string } | null;
  guest: boolean;
}

export function ReportForm({ target, guest }: Props) {
  const [result, action, busy] = useActionState(reportAction, null);
  if (result?.ok)
    return (
      <p role="status" className="rounded-xl bg-panel p-5">
        <strong className="block">Danke, deine Meldung ist da.</strong>
        <span className="text-muted">{guest ? "Wir prüfen sie. Hast du eine E-Mail-Adresse angegeben, bekommst du dort eine Antwort." : "Wir prüfen sie. Was daraus wird, siehst du auf dieser Seite."}</span>
      </p>
    );
  const label = "mb-2 block font-semibold";
  return (
    <form action={action} className="space-y-6">
      {target ? (
        <p>
          Du meldest <strong>{target.subject}</strong>
          <input type="hidden" name="username" value={target.username ?? ""} />
          <input type="hidden" name="sessionId" value={target.sessionId ?? ""} />
        </p>
      ) : (
        <div>
          <label htmlFor="target" className={label}>
            Link oder Nutzername
          </label>
          <input id="target" name="target" required maxLength={300} autoCapitalize="none" placeholder="Link zum Jam oder zum Profil" className="field" />
        </div>
      )}
      <div>
        <label htmlFor="category" className={label}>
          Grund
        </label>
        <select id="category" name="category" required defaultValue="" className="field picker">
          <option value="" disabled>
            Bitte wählen
          </option>
          {Object.entries(REPORT_CATEGORIES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="detail" className={label}>
          Was ist passiert?
        </label>
        <textarea id="detail" name="detail" required minLength={10} maxLength={2000} rows={4} className="field" />
      </div>
      {guest && (
        <div>
          <label htmlFor="email" className={label}>
            E-Mail <span className="font-normal text-muted">(freiwillig, für unsere Antwort)</span>
          </label>
          <input id="email" name="email" type="email" maxLength={200} autoComplete="email" className="field" />
        </div>
      )}
      {result && !result.ok && (
        <p role="alert" className="text-sm text-[#ff9ca1]">
          {result.error}
        </p>
      )}
      <div>
        <button disabled={busy} className="btn btn-primary px-6">
          Meldung senden
        </button>
        <p className="mt-3 text-sm text-muted">
          Mit dem Senden bestätigst du, dass deine Angaben nach bestem Wissen stimmen. Die gemeldete Person erfährt nicht, wer sie
          gemeldet hat.
        </p>
      </div>
    </form>
  );
}
