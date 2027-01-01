import { Avatar, StaffBadge } from "@flickmates/shared/react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { toggleFollowAction } from "@/app/actions";
import { Empty } from "@/components/bits";
import { FilmArt } from "@/components/film-art";
import { SessionGrid } from "@/components/session-card";
import { isDauerkino } from "@/lib/dauerkino";
import { isStaff } from "@/lib/roles";
import { currentUser } from "@/server/auth";
import { hostSessions, pastSessions, profile } from "@/server/queries";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await profile((await params).username))?.name };
}

export default async function Page({ params }: Props) {
  const me = await currentUser();
  const host = await profile((await params).username, me?.id);
  if (!host) notFound();
  const [next, past] = await Promise.all([hostSessions(host.id, me?.id), pastSessions(host.id, me?.id)]);
  return (
    <>
      <section className="bg-linear-to-r from-violet-deep to-plum">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-4 py-12 sm:px-8">
          <Avatar {...host} size={112} />
          <div className="min-w-0 flex-1 max-sm:basis-1/2">
            <h1 className="display text-4xl break-words hyphens-auto sm:text-6xl">{host.name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-text/80">
              <StaffBadge role={host.role} />
              <span>
                @{host.username} · {host.followers.toLocaleString("de-DE")} Follower
              </span>
            </p>
            {host.bio && <p className="mt-3 max-w-xl whitespace-pre-line">{host.bio}</p>}
            {isStaff(me) && (
              <Link href={isDauerkino(host.id) ? "/verwaltung/dauerkino" : `/verwaltung/konten/${host.username}`} className="mt-3 mr-5 inline-block text-sm font-semibold text-lilac-light hover:underline">
                Verwalten
              </Link>
            )}
            {me?.id !== host.id && (
              <Link href={`/melden?nutzer=${host.username}`} className="mt-3 inline-block text-sm text-text/70 hover:text-text hover:underline">
                Melden
              </Link>
            )}
          </div>
          {me?.id === host.id ? (
            <Link href="/einstellungen" className="btn btn-quiet">
              Profil bearbeiten
            </Link>
          ) : (
            <form action={toggleFollowAction.bind(null, host.id, host.username)}>
              <button className={`btn px-6 ${host.following ? "btn-quiet" : "btn-primary"}`}>
                {host.following ? "Du folgst" : "Folgen"}
              </button>
            </form>
          )}
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-14 px-4 py-12 sm:px-8">
        <section>
          <h2 className="display mb-5 text-4xl">Live und demnächst</h2>
          {next.length ? <SessionGrid sessions={next} /> : <Empty title="Gerade nichts geplant" />}
        </section>
        {past.length > 0 && (
          <section>
            <h2 className="display mb-5 text-4xl">Schon gezeigt</h2>
            <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
              {past.map((s) => (
                <li key={s.id}>
                  <Link href={s.film.id ? `/film/${s.film.id}` : `/s/${s.id}`} className="block">
                    <span className="relative block aspect-2/3 overflow-hidden rounded-lg">
                      <FilmArt film={s.film} kind="poster" sizes="180px" />
                    </span>
                    <span className="mt-2 line-clamp-1 block text-sm text-muted">{s.film.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
