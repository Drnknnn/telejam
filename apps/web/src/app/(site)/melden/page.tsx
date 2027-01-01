import type { Metadata } from "next";
import { ReportForm } from "@/components/report-form";
import { When } from "@/components/time";
import { DECISION_LABELS } from "@/lib/reports";
import { currentUser } from "@/server/auth";
import { findTarget, ownReports } from "@/server/reports";

export const metadata: Metadata = { title: "Inhalt melden", robots: { index: false } };

type Props = { searchParams: Promise<{ nutzer?: string; session?: string }> };

export default async function Page({ searchParams }: Props) {
  const { nutzer, session } = await searchParams;
  const me = await currentUser();
  const [found, mine] = await Promise.all([
    findTarget({ username: typeof nutzer === "string" ? nutzer : null, sessionId: typeof session === "string" ? session : null }),
    me ? ownReports(me.id) : [],
  ]);
  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-8">
      <h1 className="display mb-8 text-5xl sm:text-6xl">Inhalt melden</h1>
      <ReportForm target={found && { subject: found.subject, username: nutzer, sessionId: session }} guest={!me} />
      {mine.length > 0 && (
        <section className="mt-14">
          <h2 className="display mb-5 text-4xl">Deine Meldungen</h2>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {mine.map((r) => (
              <li key={r.id} className="flex justify-between gap-4 py-3">
                <span className="min-w-0 break-words">
                  <strong className="block">{r.subject}</strong>
                  <span className="text-muted">
                    {r.decision ? DECISION_LABELS[r.decision] : "Wird geprüft"}
                    {r.note && `: ${r.note}`}
                  </span>
                </span>
                <span className="shrink-0 text-muted">
                  <When iso={r.createdAt.toISOString()} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
