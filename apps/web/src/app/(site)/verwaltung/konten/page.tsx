import { Avatar, StaffBadge } from "@flickmates/shared/react";
import Link from "next/link";
import { When } from "@/components/time";
import { isBlocked } from "@/lib/roles";
import { requireStaff } from "@/server/auth";
import { usersOverview } from "@/server/staff";

type Row = Awaited<ReturnType<typeof usersOverview>>["team"][number];

function People({ title, people, note }: { title: string; people: Row[]; note?: (who: Row) => React.ReactNode }) {
  return (
    <section>
      <h2 className="display mb-4 text-3xl">{title}</h2>
      <ul className="divide-y divide-line border-y border-line">
        {people.map((p) => (
          <li key={p.id}>
            <Link href={`/verwaltung/konten/${p.username}`} className="flex items-center gap-4 py-3 hover:bg-panel">
              <Avatar {...p} size={40} />
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{p.name}</strong>
                <span className="block truncate text-sm text-muted">{note?.(p) ?? `@${p.username}`}</span>
              </span>
              <StaffBadge role={p.role} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const banNote = (p: Row) => (
  <>
    Gesperrt{p.blockedUntil ? <> bis <When iso={p.blockedUntil.toISOString()} /></> : " auf Dauer"}: {p.reason}
  </>
);

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireStaff();
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().replace(/^@/, "").slice(0, 60) ?? "";
  const { found, team, banned, newest } = await usersOverview(q);
  return (
    <div className="max-w-2xl space-y-12">
      <form role="search" className="flex gap-2">
        <input name="q" type="search" defaultValue={q} key={q} aria-label="Konto suchen" placeholder="Name oder Nutzername" className="field" />
        <button className="btn btn-primary">Suchen</button>
      </form>
      {found ? (
        found.length ? (
          <People title="Treffer" people={found} note={(p) => (isBlocked(p) ? banNote(p) : undefined)} />
        ) : (
          <p className="text-muted">Kein Konto mit diesem Namen.</p>
        )
      ) : (
        <>
          <People title="Team" people={team} />
          {banned.length > 0 && <People title="Gesperrt" people={banned} note={banNote} />}
          <People title="Neueste Konten" people={newest} />
        </>
      )}
    </div>
  );
}
