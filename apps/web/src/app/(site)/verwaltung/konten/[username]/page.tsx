import { Avatar, StaffBadge } from "@flickmates/shared/react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { unblockAction } from "@/app/staff-actions";
import { BlockForm, EndSession, RoleForm } from "@/components/staff/forms";
import { When } from "@/components/time";
import { isAdmin, isBlocked, mayModerate } from "@/lib/roles";
import { requireStaff } from "@/server/auth";
import { accountOverview } from "@/server/staff";

export default async function Page({ params }: { params: Promise<{ username: string }> }) {
  const me = await requireStaff();
  const account = await accountOverview(decodeURIComponent((await params).username));
  if (!account) notFound();
  const { who, recent, messages, bans, jams, reports, log } = account;
  const may = mayModerate(me, who);
  const blocked = isBlocked(who);
  const list = "divide-y divide-line border-y border-line";
  const heading = "display mb-4 text-3xl";
  return (
    <div className="space-y-12">
      <div className="flex flex-wrap items-center gap-5">
        <Avatar {...who} size={72} />
        <div className="min-w-0 flex-1">
          <h2 className="display text-4xl break-words">{who.name}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-muted">
            <StaffBadge role={who.role} />
            <span>
              @{who.username} · dabei seit <When iso={who.createdAt.toISOString()} />
            </span>
          </p>
          <p className="mt-1 text-muted">
            {messages.toLocaleString("de-DE")} {messages === 1 ? "Nachricht" : "Nachrichten"} · {reports} {reports === 1 ? "Meldung" : "Meldungen"}
          </p>
        </div>
        <Link href={`/u/${who.username}`} className="btn btn-quiet">
          Zum Profil
        </Link>
      </div>

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <div className="space-y-12">
          <section>
            <h3 className={heading}>Sperre</h3>
            {blocked ? (
              <div className="rounded-xl bg-panel p-5">
                <p>
                  <strong>
                    {who.blockedUntil ? <>Gesperrt bis <When iso={who.blockedUntil.toISOString()} /></> : "Dauerhaft gesperrt"}
                  </strong>
                  <span className="mt-1 block text-muted">{who.blockedReason}</span>
                </p>
                <form action={unblockAction.bind(null, who.id)} className="mt-4">
                  <button className="btn btn-quiet">Sperre aufheben</button>
                </form>
              </div>
            ) : may ? (
              <>
                <p className="mb-4 text-muted">
                  Gesperrte können sich nicht mehr anmelden. Ihre offenen Jams enden, und ihre Nachrichten in laufenden Chats verschwinden.
                  Eine dauerhafte Sperre entfernt alle ihre Nachrichten.
                </p>
                <BlockForm userId={who.id} />
              </>
            ) : (
              <p className="text-muted">{me.id === who.id ? "Das bist du." : "Hier darf nur ein Admin eingreifen."}</p>
            )}
          </section>

          {isAdmin(me) && me.id !== who.id && !blocked && (
            <section>
              <h3 className={heading}>Rolle</h3>
              <RoleForm userId={who.id} role={who.role} />
              <p className="mt-3 text-sm text-muted">
                Moderatoren greifen in allen Chats ein, bearbeiten Meldungen und sperren Konten. Admins vergeben außerdem Rollen und verwalten
                das Dauerkino.
              </p>
            </section>
          )}

          {jams.length > 0 && (
            <section>
              <h3 className={heading}>Offene Jams</h3>
              <ul className={list}>
                {jams.map((j) => (
                  <li key={j.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <Link href={`/s/${j.id}`} className="min-w-0 hover:text-lilac">
                      <strong className="block truncate">{j.title}</strong>
                      <span className="text-sm text-muted">
                        <When iso={j.startsAt.toISOString()} />
                      </span>
                    </Link>
                    {may && <EndSession id={j.id} />}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(log.length > 0 || bans.length > 0) && (
            <section>
              <h3 className={heading}>Vorgeschichte</h3>
              <ul className={`text-sm ${list}`}>
                {bans.map((b) => (
                  <li key={b.hostId} className="py-2.5 break-words">
                    Im Chat von {b.name} gesperrt{b.until ? <> bis <When iso={b.until.toISOString()} /></> : " auf Dauer"}
                    {b.reason && <span className="block text-muted">{b.reason}</span>}
                  </li>
                ))}
                {log.map((l) => (
                  <li key={l.id} className="py-2.5 break-words">
                    {l.detail}
                    <span className="block text-muted">
                      {l.by ?? "System"}, <When iso={l.at.toISOString()} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section>
          <h3 className={heading}>Letzte Nachrichten</h3>
          {recent.length ? (
            <ul className={`text-sm ${list}`}>
              {recent.map((m) => (
                <li key={m.id} className="py-2.5 break-words">
                  <span className={m.deletedAt ? "text-muted line-through" : ""}>{m.text}</span>
                  <span className="block text-muted">
                    {m.title}, <When iso={m.at.toISOString()} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Noch nichts geschrieben. Nachrichten aus privaten Jams stehen hier nicht.</p>
          )}
        </section>
      </div>
    </div>
  );
}
