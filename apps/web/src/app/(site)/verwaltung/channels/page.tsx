import { Avatar } from "@flickmates/shared/react";
import { ChevronDown, ChevronUp } from "lucide-react";
import Link from "next/link";
import { moveCinemaAction } from "@/app/staff-actions";
import { NewCinema } from "@/components/staff/new-cinema";
import { Clock } from "@/components/time";
import { requireAdmin } from "@/server/auth";
import { cinemaPlans, loadCinemas } from "@/server/cinemas";
import { dauerkinoEnabled } from "@/server/env";

export default async function Page() {
  await requireAdmin();
  const rooms = await loadCinemas();
  const plans = await cinemaPlans(rooms.map((r) => r.cinema.id), 1);
  return (
    <div className="max-w-3xl space-y-12">
      {!dauerkinoEnabled() && <p className="rounded-xl bg-panel p-4 text-[#f5d565]">Die Channels sind auf diesem Server ausgeschaltet (DAUERKINO=0).</p>}
      <section>
        <h2 className="display text-3xl">Channels</h2>
        <p className="mt-2 mb-5 text-muted">In dieser Reihenfolge stehen sie auch auf der Startseite. Filme beginnen immer zur vollen Stunde.</p>
        <ul className="divide-y divide-line border-y border-line">
          {rooms.map(({ cinema, session, films, image }, i) => {
            const plan = plans.get(cinema.id);
            const current = films.find((f) => f.id === (plan?.breakUntil ? cinema.nextId : cinema.currentId));
            return (
              <li key={cinema.id} className="flex items-center gap-3 py-3">
                <div className="flex flex-col">
                  {([[-1, "nach oben", ChevronUp], [1, "nach unten", ChevronDown]] as const).map(([step, label, Icon]) => (
                    <form key={step} action={moveCinemaAction.bind(null, cinema.id, step)}>
                      <button
                        aria-label={`${cinema.title} ${label}`}
                        disabled={step < 0 ? i === 0 : i === rooms.length - 1}
                        className="grid h-6 w-8 cursor-pointer place-items-center rounded text-muted hover:text-text disabled:cursor-default disabled:opacity-25"
                      >
                        <Icon className="size-4" />
                      </button>
                    </form>
                  ))}
                </div>
                <Link href={`/verwaltung/channels/${cinema.id}`} className="flex min-w-0 flex-1 items-center gap-4 hover:text-lilac">
                  <Avatar name={cinema.title} color="#27262e" image={image} size={44} />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate">{cinema.title}</strong>
                    <span className="block truncate text-sm text-muted">
                      {!cinema.active ? (
                        "Geschlossen"
                      ) : plan?.breakUntil ? (
                        <>
                          Pause bis <Clock iso={plan.breakUntil} />
                          {current && `, dann ${current.title}`}
                        </>
                      ) : session && current ? (
                        `Läuft: ${current.title}`
                      ) : (
                        "Startet gleich"
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm text-muted">
                    {films.length} {films.length === 1 ? "Film" : "Filme"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2 className="display text-3xl">Neuer Channel</h2>
        <p className="mt-2 mb-5 text-muted">Er bleibt geschlossen, bis du ein Programm zusammengestellt hast und ihn öffnest.</p>
        <NewCinema />
      </section>
    </div>
  );
}
