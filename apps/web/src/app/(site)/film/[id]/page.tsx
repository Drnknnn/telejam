import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Empty } from "@/components/bits";
import { FilmArt } from "@/components/film-art";
import { SessionGrid } from "@/components/session-card";
import { Trailer } from "@/components/trailer";
import { getDb } from "@/server/db";
import { filmSessions } from "@/server/queries";
import { films } from "@/server/schema";

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  if (!/^\d{1,9}$/.test(id)) return null;
  const [film] = await getDb().select().from(films).where(eq(films.id, Number(id)));
  return film ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id))?.title };
}

export default async function Page({ params }: Props) {
  const film = await load((await params).id);
  if (!film) notFound();
  const sessions = await filmSessions(film.id);
  return (
    <div className="mx-auto max-w-6xl space-y-14 px-4 py-12 sm:px-8">
      <section className="grid gap-8 sm:grid-cols-[14rem_1fr]">
        <div className="relative aspect-2/3 max-w-56 overflow-hidden rounded-xl">
          <FilmArt film={film} kind="poster" sizes="224px" priority />
        </div>
        <div>
          <h1 className="display text-5xl sm:text-7xl">{film.title}</h1>
          <p className="mt-3 text-muted">
            {[film.year, film.runtime && `${film.runtime} Min.`, ].filter(Boolean).join(" · ")}
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {film.genres.map((g) => (
              <li key={g}>
                <Link href={`/stoebern?genre=${encodeURIComponent(g)}`} className="choice block bg-panel">
                  {g}
                </Link>
              </li>
            ))}
          </ul>
          {film.overview && <p className="mt-5 max-w-2xl text-lg leading-relaxed">{film.overview}</p>}
        </div>
      </section>
      {film.trailer && <Trailer id={film.trailer} title={film.title} />}
      <section>
        <h2 className="display mb-5 text-4xl">Jams zu diesem Film</h2>
        {sessions.length ? (
          <SessionGrid sessions={sessions} titled />
        ) : (
          <Empty title="Noch kein Jam geplant">
            <Link href="/planen" className="font-semibold text-lilac hover:underline">
              Selbst einen planen
            </Link>
          </Empty>
        )}
      </section>
    </div>
  );
}
