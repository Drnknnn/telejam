import type { Metadata } from "next";
import { Avatar } from "@flickmates/shared/react";
import Link from "next/link";
import { removeModAction, unbanAction } from "@/app/actions";
import { AddMod } from "@/components/add-mod";
import { When } from "@/components/time";
import { DECISION_LABELS } from "@/lib/reports";
import { requireUser } from "@/server/auth";
import { channelOverview, type LogEntry } from "@/server/moderation";
import { decisionsAbout } from "@/server/reports";

export const metadata: Metadata = { title: "Moderation" };

const length = (minutes: number | null) => {
  if (minutes === null) return "dauerhaft";
  if (minutes < 60) return `für ${minutes} Minuten`;
  if (minutes === 60) return "für 1 Stunde";
  return minutes <= 1440 ? `für ${minutes / 60} Stunden` : `für ${minutes / 1440} Tage`;
};

function sentence({ action, by, name, minutes }: LogEntry) {
  const [who, whom] = [by ?? "Jemand", name ?? "jemanden"];
  switch (action) {
    case "delete":
      return `${who} hat eine Nachricht von ${whom} gelöscht`;
    case "ban":
      return `${who} hat ${whom} ${length(minutes)} gesperrt`;
    case "unban":
      return `${who} hat die Sperre von ${whom} aufgehoben`;
    case "mod":
      return `${who} hat ${whom} zum Mod gemacht`;
    case "unmod":
      return `${who} hat ${whom} die Modrechte entzogen`;
    case "clear":
      return `${who} hat den Chat geleert`;
  }
}

type Person = { id: string; name: string; username: string; color: string; image: string | null };

function Row({ who, note, children }: { who: Person; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <Link href={`/u/${who.username}`} className="flex min-w-0 flex-1 items-center gap-3 hover:text-lilac">
        <Avatar {...who} size={40} />
        <span className="min-w-0">
          <strong className="block truncate">{who.name}</strong>
          <span className="block truncate text-sm text-muted">{note ?? `@${who.username}`}</span>
        </span>
      </Link>
      {children}
    </li>
  );
}

export default async function Page() {
  const me = await requireUser("/moderation");
  const [{ mods, bans, log, moderates }, decisions] = await Promise.all([channelOverview(me.id), decisionsAbout(me.id)]);
  const list = "divide-y divide-line border-y border-line";
  return (
    <div className="mx-auto max-w-2xl space-y-12 px-4 py-12 sm:px-8">
      <h1 className="display text-6xl">Moderation</h1>

      {decisions.length > 0 && (
        <section>
          <h2 className="display text-4xl">Von TeleJam entschieden</h2>
          <p className="mt-2 mb-5 text-muted">
            Nicht einverstanden? Schreib uns an die Adresse im{" "}
            <Link href="/impressum" className="underline hover:text-text">
              Impressum
            </Link>
            .
          </p>
          <ul className={list}>
            {decisions.map((d) => (
              <li key={d.id} className="py-3 break-words">
                {d.subject}: {DECISION_LABELS[d.decision!]}
                <span className="block text-sm text-muted">{d.note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="display text-4xl">Deine Mods</h2>
        <p className="mt-2 mb-5 text-muted">
          Mods löschen Nachrichten und sperren Leute im Chat. Das gilt für alle deine Jams, auch für künftige.
        </p>
        <AddMod />
        {mods.length > 0 && (
          <ul className={`mt-5 ${list}`}>
            {mods.map((m) => (
              <Row key={m.id} who={m}>
                <form action={removeModAction.bind(null, m.id)}>
                  <button aria-label={`${m.name} die Modrechte entziehen`} className="btn btn-quiet">
                    Entfernen
                  </button>
                </form>
              </Row>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="display mb-5 text-4xl">Gesperrt</h2>
        {bans.length ? (
          <ul className={list}>
            {bans.map((b) => (
              <Row
                key={b.id}
                who={b}
                note={
                  <>
                    {b.until ? <>bis <When iso={b.until.toISOString()} /></> : "dauerhaft"}
                    {b.by && ` · von ${b.by}`}
                    {b.reason && ` · ${b.reason}`}
                  </>
                }
              >
                <form action={unbanAction.bind(null, b.id)}>
                  <button aria-label={`Sperre von ${b.name} aufheben`} className="btn btn-quiet">
                    Aufheben
                  </button>
                </form>
              </Row>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Niemand. Sperren kannst du im Chat mit einem Klick auf den Namen.</p>
        )}
      </section>

      {log.length > 0 && (
        <section>
          <h2 className="display mb-5 text-4xl">Verlauf</h2>
          <ul className={`text-sm ${list}`}>
            {log.map((entry) => (
              <li key={entry.id} className="flex justify-between gap-4 py-2.5">
                <span className="min-w-0 break-words">
                  {sentence(entry)}
                  {entry.detail && <span className="block text-muted">„{entry.detail}“</span>}
                </span>
                <span className="shrink-0 text-muted">
                  <When iso={entry.at.toISOString()} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {moderates.length > 0 && (
        <section>
          <h2 className="display mb-5 text-4xl">Du bist Mod bei</h2>
          <ul className={list}>
            {moderates.map((m) => (
              <Row key={m.id} who={m} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
