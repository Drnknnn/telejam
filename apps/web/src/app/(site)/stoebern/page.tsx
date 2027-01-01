import { PROVIDER_NAMES, type Provider } from "@flickmates/shared";
import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty } from "@/components/bits";
import { Dropdown } from "@/components/dropdown";
import { ProviderLogo } from "@/components/provider-logo";
import { SessionGrid } from "@/components/session-card";
import { byViewers, matches, WHEN, type Filters, type Jam, type Viewer, type When } from "@/lib/browse";
import { tagsFor } from "@/lib/tags";
import { currentUser } from "@/server/auth";
import { viewerZone } from "@/server/country";
import { demoEnabled, discordEnabled } from "@/server/env";
import { followedHosts, upcomingSessions } from "@/server/queries";

type Params = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<Params> };

const SORT = { zuschauer: "Meiste Zuschauer", start: "Startzeit", beliebt: "Meiste Zusagen" } as const;
type Sort = keyof typeof SORT;
const order: Record<Sort, (a: Jam, b: Jam) => number> = {
  zuschauer: byViewers,
  start: (a, b) => a.startsAt.localeCompare(b.startsAt),
  beliebt: (a, b) => b.going - a.going || byViewers(a, b),
};
const one = (value: Params[string]) => (Array.isArray(value) ? value[0] : value) || undefined;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return { title: one((await searchParams).genre)?.slice(0, 40) ?? "Stöbern" };
}

export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const me = await currentUser();
  const [all, hosts, timeZone] = await Promise.all([upcomingSessions(), me ? followedHosts(me.id) : [], viewerZone()]);
  const viewer: Viewer = { followed: new Set(hosts.map((h) => h.id)), timeZone, now: Date.now() };

  const when = one(params.wann);
  const chosen = {
    genre: one(params.genre)?.slice(0, 40),
    // Solange nirgends etwas läuft, startet die Seite mit allem, was geplant ist.
    wann: when && when in WHEN ? (when as When) : all.some((s) => s.status === "live") ? "live" : "alle",
    // Ohne gefolgte Hosts gibt es den Filter nicht, ein alter Link zeigt dann einfach alles.
    gefolgt: hosts.length && one(params.gefolgt) ? "1" : undefined,
    dienst: one(params.dienst),
    tag: one(params.tag),
  } satisfies Filters;
  const wish = one(params.sortierung);
  const sort: Sort = wish && wish in SORT ? (wish as Sort) : chosen.wann === "live" || chosen.wann === "alle" ? "zuschauer" : "start";

  const found = all.filter((s) => matches(s, chosen, viewer)).sort(order[sort]);
  const narrowed = Boolean(chosen.genre || chosen.gefolgt || chosen.dienst || chosen.tag);
  const otherTimes =
    narrowed && chosen.wann !== "alle"
      ? all
          .filter((s) => !found.includes(s) && matches(s, { ...chosen, wann: "alle" }, viewer))
          .sort(order.start)
          .slice(0, 8)
      : [];

  const href = (change: Partial<Record<keyof Filters | "sortierung", string | undefined>>) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...chosen, wann: when, sortierung: wish, ...change })) if (value) query.set(key, value);
    return `/stoebern${query.size ? `?${query}` : ""}`;
  };
  /** Eine Auswahl samt Trefferzahl, wenn alle anderen Filter so bleiben. */
  const option = (key: keyof Filters, value: string | undefined, text: string, extra: Partial<Option> = {}): Option => ({
    text,
    href: href({ [key]: value }),
    active: chosen[key] === value,
    count: all.filter((s) => matches(s, { ...chosen, [key]: value } as Filters, viewer)).length,
    ...extra,
  });
  const genres = [...new Set([...all.flatMap((s) => s.film.genres), ...(chosen.genre ? [chosen.genre] : [])])].sort((a, b) => a.localeCompare(b, "de"));
  const services = (Object.keys(PROVIDER_NAMES) as Provider[]).filter((p) => p !== "demo" || demoEnabled());

  return (
    <div className="mx-auto max-w-[100rem] space-y-10 px-4 py-8 sm:px-6 sm:pb-16">
      <h1 className="sr-only">Stöbern</h1>
      <div className="display flex flex-wrap items-baseline gap-x-2.5 gap-y-3 text-3xl leading-tight sm:gap-x-3 sm:text-4xl">
        <span>Zeig mir</span>
        <Word label="Genre" options={[option("genre", undefined, "alles"), ...genres.map((g) => option("genre", g, g))]} />
        <Word label="Wann" options={Object.entries(WHEN).map(([key, text]) => option("wann", key, text))} />
        {hosts.length > 0 && (
          <>
            <span>von</span>
            <Word label="Hosts" options={[option("gefolgt", undefined, "allen Hosts"), option("gefolgt", "1", "meinen Hosts")]} />
          </>
        )}
        <span>auf</span>
        <Word
          label="Dienst"
          options={[
            option("dienst", undefined, "allen Diensten"),
            ...services.map((p) => option("dienst", p, PROVIDER_NAMES[p], { icon: <ProviderLogo provider={p} size={24} /> })),
          ]}
        />
      </div>

      <section aria-label="Jams" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line pb-4 text-sm">
          <p role="status" className="text-muted">
            {found.length} {found.length === 1 ? "Jam" : "Jams"}
            {narrowed && (
              <Link
                href={href({ genre: undefined, gefolgt: undefined, dienst: undefined, tag: undefined })}
                scroll={false}
                className="ml-3 font-semibold text-lilac hover:underline"
              >
                Filter zurücksetzen
              </Link>
            )}
          </p>
          <div className="flex items-center gap-6">
            <Menu
              label="Stichwort"
              options={[option("tag", undefined, "Alle Stichworte"), ...tagsFor(discordEnabled()).map((t) => option("tag", t, t))]}
            />
            <Menu
              label="Sortierung"
              options={Object.entries(SORT).map(([key, text]) => ({ text, href: href({ sortierung: key }), active: key === sort }))}
            />
          </div>
        </div>
        {found.length ? (
          <SessionGrid sessions={found} />
        ) : (
          <Empty title={otherTimes.length ? `Dazu ist ${WHEN[chosen.wann]} nichts dabei` : "Dazu ist gerade nichts geplant"}>
            {!otherTimes.length && (
              <Link href="/planen" className="font-semibold text-lilac hover:underline">
                Plane selbst einen Jam
              </Link>
            )}
          </Empty>
        )}
      </section>

      {otherTimes.length > 0 && (
        <section>
          <h2 className="display mb-5 text-3xl">Passt auch, zu anderer Zeit</h2>
          <SessionGrid sessions={otherTimes} />
        </section>
      )}
    </div>
  );
}

interface Option {
  text: string;
  href: string;
  active: boolean;
  count?: number;
  icon?: React.ReactNode;
}

/** Auswahl als Links: teilbar und mit Zurück-Knopf nutzbar. Am Handy klappt sie am unteren Rand auf. */
function Choices({ options }: { options: Option[] }) {
  return options.map(({ text, href, active, count, icon }) => (
    <Link
      key={text}
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 font-sans text-base leading-normal font-medium tracking-normal hover:bg-line aria-[current]:bg-line aria-[current]:font-bold ${count === 0 && !active ? "text-muted/70" : "text-text"}`}
    >
      {icon && (
        <span aria-hidden className="flex">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{text}</span>
      {count !== undefined && <span className="text-sm font-normal text-muted tabular-nums">{count}</span>}
    </Link>
  ));
}

const SHEET =
  "w-64 max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain max-sm:fixed max-sm:inset-x-3 max-sm:bottom-3 max-sm:w-auto";

/** Ein Wort im Filtersatz, das sich ändern lässt. */
function Word({ label, options }: { label: string; options: Option[] }) {
  const text = options.find((o) => o.active)?.text ?? options[0]!.text;
  return (
    <nav aria-label={label}>
      <Dropdown
        label={`${label}: ${text}`}
        panel={`left-0 ${SHEET}`}
        className="flex items-center gap-1 border-b-2 border-lilac pb-0.5 text-lilac-light hover:border-lilac-light hover:text-text"
        trigger={
          <>
            {text} <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open/menu:rotate-180" />
          </>
        }
      >
        <Choices options={options} />
      </Dropdown>
    </nav>
  );
}

function Menu({ label, options }: { label: string; options: Option[] }) {
  const text = options.find((o) => o.active)?.text ?? label;
  return (
    <nav aria-label={label}>
      <Dropdown
        label={`${label}: ${text}`}
        panel={`right-0 ${SHEET}`}
        className="flex items-center gap-1.5 py-1.5 font-semibold hover:text-lilac"
        trigger={
          <>
            {text} <ChevronDown aria-hidden className="size-4 text-muted transition-transform group-open/menu:rotate-180" />
          </>
        }
      >
        <Choices options={options} />
      </Dropdown>
    </nav>
  );
}
