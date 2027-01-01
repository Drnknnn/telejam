import Link from "next/link";
import { Featured } from "@/components/featured";
import { FilmIdeas } from "@/components/film-ideas";
import { LiveNow } from "@/components/live-now";
import { LiveHosts } from "@/components/rail";
import { SessionGrid } from "@/components/session-card";
import { TimeList } from "@/components/time-list";
import { Welcome } from "@/components/welcome";
import { byViewers, pickFeatured } from "@/lib/browse";
import { inProgrammeOrder } from "@/lib/dauerkino";
import { dayKey, dayLabel } from "@/lib/days";
import { currentUser } from "@/server/auth";
import { viewerCountry, viewerZone } from "@/server/country";
import { demoEnabled } from "@/server/env";
import { suggestedFilms } from "@/server/films";
import { followedHosts, joinedSessions, upcomingSessions } from "@/server/queries";

export default async function Home() {
  const me = await currentUser();
  const [all, mine, followed, timeZone] = await Promise.all([
    upcomingSessions(),
    me ? joinedSessions(me.id) : [],
    me ? followedHosts(me.id) : [],
    viewerZone(),
  ]);
  const featured = pickFeatured(all, { followed: new Set(followed.map((h) => h.id)), now: Date.now() });
  const shown = new Set(featured.map((s) => s.id));
  // Was oben schon groß steht, rückt hier nach hinten.
  const live = all
    .filter((s) => s.status === "live" && !s.auto)
    .sort((a, b) => Number(shown.has(a.id)) - Number(shown.has(b.id)) || byViewers(a, b));
  const cinema = all.filter((s) => s.auto).sort(inProgrammeOrder);
  const genres = Object.entries(Object.groupBy(live.flatMap((s) => s.film.genres), (g) => g))
    .sort(([a, x], [b, y]) => y!.length - x!.length || a.localeCompare(b))
    .map(([name]) => name)
    .slice(0, 10);
  const later = all.filter((s) => s.status !== "live" && !mine.some((m) => m.id === s.id));
  const day = later[0] && dayKey(Date.parse(later[0].startsAt), timeZone);
  const next = later.filter((s) => dayKey(Date.parse(s.startsAt), timeZone) === day).slice(0, 6);
  const list = { timeZone, userId: me?.id, joined: new Set(mine.filter((s) => s.host.id !== me?.id).map((s) => s.id)) };

  // Wer schon einen Jam geplant hat, braucht keinen Anstoß mehr.
  const hosting = mine.some((s) => s.host.id === me?.id);
  const ideas = hosting ? [] : await suggestedFilms(await viewerCountry(me));
  // Zugesagte bleiben im Popup stehen, sonst verschwände die Zeile unter dem Klick.
  const planned = all.filter((s) => s.status === "planned");
  const welcome = me && !me.welcomedAt && !hosting && (
    <Welcome name={me.name} films={ideas.slice(0, 4)} jams={(planned.length ? planned : live.length ? live : cinema).slice(0, 3)} joined={[...list.joined]} />
  );

  if (!all.length && !mine.length)
    return (
      <>
        {welcome}
        <Intro loggedIn={Boolean(me)} />
      </>
    );
  return (
    <div className="mx-auto max-w-[100rem] space-y-14 px-4 py-6 sm:px-6 sm:pt-8 sm:pb-16">
      {welcome}
      <LiveHosts followed={followed} />
      {featured.length > 0 && <Featured sessions={featured} current={all.map((s) => `${s.id}:${s.status}`)} joined={[...list.joined]} userId={me?.id} />}
      {!me && <Pitch />}
      {mine.length > 0 && (
        <Row title="Deine Jams">
          <TimeList sessions={mine} withDay {...list} />
        </Row>
      )}
      {live.length > 0 && (
        <Row title="Läuft gerade" href="/stoebern?wann=live">
          <LiveNow sessions={live} genres={genres} />
        </Row>
      )}
      {ideas.length > 0 && (
        <Row title="Was zeigst du als Nächstes?" text="Such dir einen Film aus, setz eine Uhrzeit und lade deine Leute ein." href="/planen" action="Anderen Film suchen">
          <FilmIdeas films={ideas} />
        </Row>
      )}
      {cinema.length > 0 && (
        <Row title="Channels" text="Hier läuft immer etwas: kostenlose Filme von YouTube, für alle zur selben Zeit. Ohne Abo und ohne Plugin.">
          <SessionGrid sessions={cinema} />
        </Row>
      )}
      {next.length > 0 && (
        <Row title={dayLabel(next[0]!.startsAt, timeZone)} href="/stoebern?wann=woche">
          <TimeList sessions={next} {...list} />
        </Row>
      )}
    </div>
  );
}

function Row({ title, text, href, action, children }: { title: string; text?: string; href?: string; /** Statt „Alle ansehen“ */ action?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="display text-3xl">{title}</h2>
          {text && <p className="mt-2 max-w-2xl text-muted">{text}</p>}
        </div>
        {href && (
          <Link href={href} aria-label={action ?? `${title}: alle ansehen`} className="shrink-0 font-semibold text-muted hover:text-text hover:underline">
            {action ?? "Alle ansehen"}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function Intro({ loggedIn }: { loggedIn: boolean }) {
  return (
    <section className="bg-linear-to-b from-violet-deep to-night">
      <div className="mx-auto max-w-6xl px-4 pt-20 pb-10 sm:px-8 sm:pt-28">
        <h1 className="display max-w-4xl text-6xl sm:text-8xl">Einer drückt Play. Alle jammen mit.</h1>
        <p className="mt-6 max-w-xl text-lg text-text/90">
          Ein Jam ist ein Filmabend mit Host: Bei allen läuft derselbe Film zur selben Zeit, mit Chat neben dem
          Bild und der Stimme des Hosts im Ohr.
        </p>
        <Link href={loggedIn ? "/planen" : "/register"} className="btn btn-primary mt-8 px-6 py-3 text-base">
          {loggedIn ? "Ersten Jam planen" : "Konto erstellen"}
        </Link>
        {demoEnabled() && (
          <p className="mt-4 text-muted">
            Zum Ausprobieren:{" "}
            <Link href="/testdaten" className="font-semibold text-lilac hover:underline">
              Testdaten anlegen
            </Link>
          </p>
        )}
        <div className="mt-16">
          <Pitch />
        </div>
      </div>
    </section>
  );
}

function Pitch() {
  const steps = [
    ["Plugin installieren", "Es steuert den Player bei Netflix und Prime Video. Du schaust mit deinem eigenen Abo. Für YouTube brauchst du es nicht."],
    ["Jam aussuchen", "Komm in die Lobby. 30 Minuten vor dem Start geht sie auf."],
    ["Zurücklehnen", "Nach dem Countdown öffnet sich der Film von selbst. Pausiert der Host, pausieren alle."],
  ];
  return (
    <ol className="grid gap-8 md:grid-cols-3">
      {steps.map(([title, text], i) => (
        <li key={title} className="flex gap-4">
          <span aria-hidden className="display text-5xl text-lilac">
            {i + 1}
          </span>
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1 text-muted">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
