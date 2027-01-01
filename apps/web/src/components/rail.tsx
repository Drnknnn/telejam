import { StaffIcon } from "@flickmates/shared/react";
import { cookies } from "next/headers";
import Link from "next/link";
import { byViewers } from "@/lib/browse";
import { inProgrammeOrder, isDauerkino } from "@/lib/dauerkino";
import { RAIL_COOKIE } from "@/lib/rail";
import { popularHosts, upcomingSessions, type Host } from "@/server/queries";
import { HostAvatar } from "./host-avatar";
import { Clock } from "./time";
import { RailFrame } from "./rail-frame";

interface Entry {
  host: Host;
  href: string;
  /** Der Film, der gerade läuft. Fehlt er, ist der Host nicht live. */
  film?: string;
  /** Im Dauerkino ist Pause, der Film beginnt erst dann. */
  from?: string | null;
}

/** Wer so vielen Hosts folgt, braucht in der Leiste keine Vorschläge mehr. */
const ENOUGH = 6;

/** Eingeklappt und in der Lobby schrumpft die Leiste auf die Bilder, damit mehr Platz für den Inhalt bleibt. */
const WIDE = "group-has-[[data-lobby]]/site:hidden group-data-small/rail:hidden";
/** Dort fehlt der rote Punkt neben dem Namen, also zeigt ein Ring, wer live ist. */
const RING =
  "ring-live ring-offset-2 ring-offset-night group-has-[[data-lobby]]/site:ring-2 group-data-small/rail:ring-2";

function Section({ title, href, entries }: { title: string; href?: string; entries: Entry[] }) {
  if (!entries.length) return null;
  return (
    <section>
      <h2 className={`px-2 pt-3 pb-2 text-sm font-semibold text-muted ${WIDE}`}>
        {href ? (
          <Link href={href} className="hover:text-text hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>
      <ul>
        {entries.map(({ host, href, film, from }) => (
          <li key={host.id}>
            <Link
              href={href}
              title={film ? `${host.name}: ${film}` : host.name}
              className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-panel"
            >
              <span className={`rounded-full ${!film ? "opacity-60" : isDauerkino(host.id) ? "" : RING}`}>
                <HostAvatar host={host} size={32} />
              </span>
              <span className={`min-w-0 flex-1 ${WIDE}`}>
                <span className={`block truncate text-sm font-semibold ${film ? "" : "text-muted"}`}>
                  <StaffIcon role={host.role} />
                  {host.name}
                </span>
                {film && <span className="block truncate text-xs text-muted">{from && <><Clock iso={from} />{" · "}</>}{film}</span>}
              </span>
              {film && (
                <span className={WIDE}>
                  <span aria-hidden className={`block size-2 rounded-full ${isDauerkino(host.id) ? "bg-lilac" : "bg-live"}`} />
                  <span className="sr-only">{isDauerkino(host.id) ? "Läuft" : "Live"}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Hosts mit Ziel: Wer live ist, führt in die Lobby, alle anderen ins Profil. Live steht oben. */
async function entries(hosts: Host[]): Promise<Entry[]> {
  const live = (await upcomingSessions()).filter((s) => s.status === "live").sort(byViewers);
  return hosts
    .map((host): Entry => {
      const s = live.find((l) => l.host.id === host.id);
      return s ? { host, href: `/s/${s.id}`, film: s.film.title, from: s.breakUntil } : { host, href: `/u/${host.username}` };
    })
    .sort((a, b) => Number(Boolean(b.film)) - Number(Boolean(a.film)));
}

export async function Rail({ followed }: { followed: Host[] }) {
  const known = new Set(followed.map((h) => h.id));
  const [mine, popular, cinema] = await Promise.all([
    entries(followed),
    followed.length < ENOUGH ? popularHosts().then((hosts) => entries(hosts.filter((h) => !known.has(h.id)))) : [],
    upcomingSessions().then((all) => entries(all.filter((s) => s.auto && !known.has(s.host.id)).sort(inProgrammeOrder).map((s) => s.host))),
  ]);
  if (!mine.length && !popular.length && !cinema.length) return null;
  const small = (await cookies()).get(RAIL_COOKIE)?.value === "small";
  return (
    <RailFrame startsSmall={small}>
      <Section title="Du folgst" href="/stoebern?gefolgt=1&wann=alle" entries={mine} />
      <Section title="Beliebte Hosts" entries={popular.slice(0, ENOUGH)} />
      <Section title="Dauerkino" entries={cinema} />
    </RailFrame>
  );
}

/** Am Handy ersetzt diese Reihe die Leiste. Sie zeigt nur, wer gerade live ist. */
export async function LiveHosts({ followed }: { followed: Host[] }) {
  const live = (await entries(followed)).filter((e) => e.film);
  if (!live.length) return null;
  return (
    <section aria-label="Von deinen Hosts live" className="mb-6! lg:hidden">
      <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
        {live.map(({ host, href, film }) => (
          <li key={host.id} className="w-16 shrink-0">
            <Link href={href} title={film} className="flex flex-col items-center gap-2.5 text-center">
              <span className="mt-1 rounded-full ring-2 ring-live ring-offset-3 ring-offset-night">
                <HostAvatar host={host} size={52} />
              </span>
              <span className="w-full truncate text-xs">{host.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
