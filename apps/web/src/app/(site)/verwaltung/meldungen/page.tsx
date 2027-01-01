import type { Metadata } from "next";
import Link from "next/link";
import { DecideReport } from "@/components/decide-report";
import { When } from "@/components/time";
import { DECISION_LABELS, REPORT_CATEGORIES, type ReportDecision } from "@/lib/reports";
import { isDauerkino } from "@/lib/dauerkino";
import { requireStaff } from "@/server/auth";
import { reportsOverview } from "@/server/reports";

export const metadata: Metadata = { title: "Meldungen" };

export default async function Page() {
  await requireStaff();
  const { open, closed } = await reportsOverview();
  const list = "divide-y divide-line border-y border-line";
  return (
    <div className="max-w-2xl space-y-12">
      {open.length ? (
        <ul className="space-y-4">
          {open.map(({ report: r, username }) => {
            const options: ReportDecision[] = ["none"];
            if (r.kind === "user" && r.userId && r.sessionId) options.push("messages");
            if (r.kind === "session" && r.sessionId && !isDauerkino(r.sessionId)) options.push("session");
            if (r.userId) options.push("block");
            return (
              <li key={r.id} className="rounded-xl bg-panel p-5">
                <div className="flex justify-between gap-4">
                  <strong className="min-w-0 break-words">{r.subject}</strong>
                  <span className="shrink-0 text-sm text-muted">
                    <When iso={r.createdAt.toISOString()} />
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">{REPORT_CATEGORIES[r.category]}</p>
                <p className="mt-3 break-words whitespace-pre-line">{r.detail}</p>
                <p className="mt-3 rounded-lg bg-ink p-3 text-sm break-words whitespace-pre-line text-muted">{r.evidence}</p>
                <p className="mt-3 flex flex-wrap gap-x-4 text-sm">
                  {username && (
                    <Link href={`/verwaltung/konten/${username}`} className="text-lilac hover:underline">
                      Konto
                    </Link>
                  )}
                  {r.sessionId && (
                    <Link href={`/s/${r.sessionId}`} className="text-lilac hover:underline">
                      Jam
                    </Link>
                  )}
                  {r.email && (
                    <a href={`mailto:${r.email}`} className="text-lilac hover:underline">
                      Antwort an {r.email}
                    </a>
                  )}
                </p>
                <DecideReport id={r.id} options={options} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted">Nichts offen.</p>
      )}

      {closed.length > 0 && (
        <section>
          <h2 className="display mb-5 text-4xl">Erledigt</h2>
          <ul className={`text-sm ${list}`}>
            {closed.map(({ report: r }) => (
              <li key={r.id} className="py-2.5 break-words">
                {r.subject}
                <span className="block text-muted">
                  {DECISION_LABELS[r.decision!]}
                  {r.note && `: ${r.note}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
