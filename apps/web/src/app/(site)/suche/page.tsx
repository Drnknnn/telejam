import { Avatar, StaffIcon } from "@flickmates/shared/react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty } from "@/components/bits";
import { FilmArt } from "@/components/film-art";
import { SessionGrid } from "@/components/session-card";
import { search } from "@/server/queries";

export const metadata: Metadata = { title: "Suche" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100) ?? "";
  const result = q ? await search(q) : null;
  const nothing = result && !result.sessions.length && !result.hosts.length && !result.films.length;
  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-12 sm:px-8">
      <form role="search" className="flex gap-2">
        <input name="q" type="search" defaultValue={q} key={q} aria-label="Suche" placeholder="Film, Jam oder Host" className="field py-3 text-lg" />
        <button className="btn btn-primary px-6">Suchen</button>
      </form>
      {nothing && <Empty title={`Nichts gefunden zu „${q}“`} />}
      {result && result.sessions.length > 0 && (
        <section>
          <h2 className="display mb-5 text-4xl">Jams</h2>
          <SessionGrid sessions={result.sessions} />
        </section>
      )}
      {result && result.hosts.length > 0 && (
        <section>
          <h2 className="display mb-5 text-4xl">Hosts</h2>
          <ul className="flex flex-wrap gap-3">
            {result.hosts.map((h) => (
              <li key={h.id}>
                <Link href={`/u/${h.username}`} className="flex items-center gap-3 rounded-full bg-panel py-2 pr-5 pl-2 font-semibold hover:bg-raised">
                  <Avatar {...h} size={36} />
                  <span>
                    <StaffIcon role={h.role} />
                    {h.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result && result.films.length > 0 && (
        <section>
          <h2 className="display mb-5 text-4xl">Filme</h2>
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {result.films.map((f) => (
              <li key={f.id}>
                <Link href={`/film/${f.id}`} className="relative block aspect-2/3 overflow-hidden rounded-lg">
                  <FilmArt film={f} kind="poster" sizes="180px" />
                  <span className="sr-only">{f.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
