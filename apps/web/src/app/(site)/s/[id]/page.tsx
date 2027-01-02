import { Avatar, StaffIcon } from "@flickmates/shared/react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelSessionAction, toggleFollowAction, toggleJoinAction } from "@/app/actions";
import { Availability } from "@/components/availability";
import { PrivateTag } from "@/components/bits";
import { FilmArt } from "@/components/film-art";
import { Lobby } from "@/components/lobby/lobby";
import { ProviderLogo } from "@/components/provider-logo";
import { ShareButton } from "@/components/share-button";
import { Clock, When } from "@/components/time";
import { isStreaming } from "@/lib/countries";
import { isDauerkino } from "@/lib/dauerkino";
import { VIDEO_LABEL } from "@/lib/video";
import { currentUser } from "@/server/auth";
import { viewerCountry } from "@/server/country";
import { cinemaPlans, type Upcoming } from "@/server/cinemas";
import { isStaff } from "@/lib/roles";
import { offersIn } from "@/server/offers";
import { profile, sessionDetails } from "@/server/queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await sessionDetails((await params).id);
  if (!data) return {};
  return {
    title: data.session.title,
    description: `${data.host.name} zeigt ${data.film.title}`,
    robots: data.session.isPrivate ? { index: false, follow: false } : undefined,
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const me = await currentUser();
  const data = await sessionDetails(id, me?.id);
  if (!data) notFound();
  const { session, film, host, status, going, joined } = data;
  const open = status === "open" || status === "live";
  const auto = isDauerkino(id);
  const plan = auto ? (await cinemaPlans([id], 5)).get(id) : undefined;
  const programme = plan && plan.next.length > 0 && <Programme films={plan.next} />;

  const country = await viewerCountry(me);
  const offers =
    status !== "ended" && isStreaming(session.provider) && film.tmdbId
      ? ((await offersIn(country, [film.tmdbId])).get(film.tmdbId) ?? null)
      : null;
  const availability = { film: film.title, provider: session.provider, country, offers };

  if (open && me) {
    const channel = await profile(host.username, me.id);
    return (
      <Lobby
        sessionId={id}
        provider={session.provider}
        startsAt={session.startsAt.toISOString()}
        description={session.description}
        tags={session.tags}
        isPrivate={session.isPrivate}
        film={film}
        channel={{ name: host.name, color: host.color, image: host.image }}
        availability={<Availability {...availability} newTab />}
        programme={programme}
        breaks={plan?.breaks}
        report={
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {me.id !== host.id && <ReportLink id={id} newTab />}
            {isStaff(me) && (
              <Link href={auto ? "/verwaltung/channels" : `/verwaltung/konten/${host.username}`} target="_blank" className="text-lilac hover:underline">
                {auto ? "Channel verwalten" : "Host verwalten"}
              </Link>
            )}
          </div>
        }
        hostRow={
          channel && (
            <section aria-label={auto ? "Channel" : "Host"} className="flex flex-wrap items-center gap-4 rounded-xl bg-panel p-4">
              <Link href={`/u/${host.username}`} target="_blank" className="flex min-w-0 flex-1 items-center gap-4 hover:text-lilac">
                <Avatar {...channel} size={56} />
                <span className="min-w-0">
                  <strong className="block truncate text-lg">
                    <StaffIcon role={host.role} className="size-4" />
                    {channel.name}
                  </strong>
                  <span className="text-sm text-muted">{channel.followers.toLocaleString("de-DE")} Follower</span>
                </span>
              </Link>
              {me.id !== host.id && (
                <form action={toggleFollowAction.bind(null, host.id, host.username)}>
                  <button className={`btn ${channel.following ? "btn-quiet" : "btn-primary"}`}>
                    {channel.following ? "Du folgst" : "Folgen"}
                  </button>
                </form>
              )}
            </section>
          )
        }
      />
    );
  }

  const isHost = me?.id === session.hostId;
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <FilmArt film={film} kind="backdrop" sizes="100vw" priority showTitle={false} />
          <div className="absolute inset-0 bg-linear-to-t from-night via-night/75 to-night/20" />
        </div>
        <div className="mx-auto max-w-6xl px-4 pt-28 pb-10 sm:px-8 sm:pt-44">
          <p className="mb-4 text-lg font-semibold">
            {status === "ended" ? "Vorbei" : plan?.breakUntil ? <>Pause bis <Clock iso={plan.breakUntil} /> Uhr</> : status === "live" ? "Läuft gerade" : <When iso={session.startsAt.toISOString()} />}
            <span className="ml-3 font-normal text-muted">
              <ProviderLogo provider={session.provider} size={30} />
            </span>
            {session.isPrivate && (
              <span className="ml-3 align-middle">
                <PrivateTag />
              </span>
            )}
          </p>
          <h1 className="display max-w-4xl text-6xl sm:text-8xl">{session.title}</h1>
          <p className="mt-4 text-xl">
            {film.id ? (
              <Link href={`/film/${film.id}`} className="font-semibold hover:text-lilac">
                {film.title}
              </Link>
            ) : (
              VIDEO_LABEL
            )}{" "}
            <span className="text-muted">
              {[film.year, film.runtime && `${film.runtime} Min.`].filter(Boolean).join(" · ")}
            </span>
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {status !== "ended" && (isHost || !session.isPrivate) && (
              <ShareButton sessionId={id} film={film.title} isPrivate={session.isPrivate} className="btn-quiet order-1 px-6 py-3 text-base" />
            )}
            {open ? (
              <Link href={`/login?next=/s/${id}`} className="btn btn-primary px-6 py-3 text-base">
                Anmelden und mitjammen
              </Link>
            ) : (
              status === "planned" && (
                <>
                  {!isHost && (
                    <form action={toggleJoinAction.bind(null, id)}>
                      <button className={`btn px-6 py-3 text-base ${joined ? "btn-quiet" : "btn-primary"}`}>
                        {joined ? "Doch nicht dabei" : "Ich bin dabei"}
                      </button>
                    </form>
                  )}
                  {isHost && (
                    <form action={cancelSessionAction.bind(null, id)} className="order-2">
                      <button className="btn btn-quiet px-6 py-3 text-base">Jam absagen</button>
                    </form>
                  )}
                  <p className="order-3 text-muted">Die Lobby öffnet 30 Minuten vor dem Start.</p>
                </>
              )
            )}
          </div>
          <div className="mt-6 max-w-2xl">
            <Availability {...availability} always />
            {session.onYoutube && status !== "ended" && (
              <p className="text-muted">
                Dieser Film läuft direkt auf YouTube. Du brauchst dafür einen Computer mit dem{" "}
                <Link href="/plugin" className="underline hover:text-text">
                  TeleJam-Plugin
                </Link>{" "}
                und bei einer Altersbeschränkung ein YouTube-Konto mit bestätigtem Alter.
              </p>
            )}
          </div>
          {isHost && session.isPrivate && status === "planned" && (
            <p className="mt-4 text-muted">Dieser Jam ist nirgends gelistet. Wer den Link hat, kann mitschauen.</p>
          )}
        </div>
      </section>
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-10 sm:px-8 lg:grid-cols-[1fr_20rem]">
        <div>
          {session.description && <p className="max-w-2xl text-lg leading-relaxed whitespace-pre-line">{session.description}</p>}
          {film.overview && <p className="mt-6 max-w-2xl leading-relaxed text-muted">{film.overview}</p>}
          {programme && <div className="mt-10">{programme}</div>}
        </div>
        <div className="space-y-8">
          <Link href={`/u/${host.username}`} className="flex items-center gap-4 rounded-xl bg-panel p-4 hover:bg-raised">
            <Avatar {...host} size={52} />
            <span>
              <span className="block text-sm text-muted">{auto ? "Ohne Host, rund um die Uhr" : "Host"}</span>
              <span className="text-lg font-semibold">
                <StaffIcon role={host.role} className="size-4" />
                {host.name}
              </span>
            </span>
          </Link>
          {going.length > 0 && (
            <section>
              <h2 className="mb-3 font-semibold">
                {going.length} {going.length === 1 ? "Person ist" : "Leute sind"} dabei
              </h2>
              <ul className="flex flex-wrap gap-2">
                {going.slice(0, 40).map((g) => (
                  <li key={g.id} title={g.name}>
                    <Avatar {...g} size={36} />
                    <span className="sr-only">{g.name}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!isHost && <ReportLink id={id} />}
        </div>
      </div>
    </>
  );
}

function Programme({ films }: { films: Upcoming[] }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Danach läuft</h2>
      <ol className="divide-y divide-line border-y border-line">
        {films.map((f) => (
          <li key={f.startsAt} className="flex items-baseline gap-5 py-3">
            <span className="w-14 shrink-0 font-semibold tabular-nums">
              <Clock iso={f.startsAt} />
            </span>
            <span className="min-w-0 flex-1 truncate">
              {f.title} <span className="text-muted">{f.year}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ReportLink({ id, newTab }: { id: string; newTab?: boolean }) {
  return (
    <Link href={`/melden?session=${id}`} target={newTab ? "_blank" : undefined} className="inline-block text-sm text-muted hover:text-text hover:underline">
      Jam melden
    </Link>
  );
}
