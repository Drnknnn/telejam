import { StaffIcon } from "@flickmates/shared/react";
import { Lock } from "lucide-react";
import Link from "next/link";
import type { SessionCardData } from "@/server/queries";
import { FilmArt } from "./film-art";
import { HostAvatar } from "./host-avatar";
import { ProviderLogo } from "./provider-logo";
import { Clock, When } from "./time";

/** Wann der Jam läuft, in wenigen Worten. */
export function JamTime({ session: s }: { session: SessionCardData }) {
  if (s.breakUntil)
    return (
      <span>
        Pause bis <Clock iso={s.breakUntil} />
      </span>
    );
  if (s.status === "live")
    return (
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className={`size-2 rounded-full ${s.auto ? "bg-lilac" : "bg-live"}`} />
        {s.auto ? "Läuft" : "Live"}{s.viewers > 0 && ` · ${s.viewers.toLocaleString("de-DE")}`}
        {s.viewers > 0 && <span className="sr-only">schauen zu</span>}
      </span>
    );
  return s.status === "open" ? <span className="text-lilac-light">Lobby offen</span> : <When iso={s.startsAt} />;
}

/** Kachel für einen Jam: Film, Host und Zeit. Alles Weitere steht in der Lobby. */
export function SessionCard({ session: s, titled }: { session: SessionCardData; titled: boolean }) {
  return (
    <article className="group relative">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-panel ring-lilac transition-shadow group-hover:ring-2">
        <FilmArt film={s.film} kind="backdrop" sizes="(min-width: 1280px) 22vw, (min-width: 640px) 45vw, 92vw" />
        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-ink/90 px-3 py-1 text-sm font-semibold">
          <JamTime session={s} />
        </span>
        <span className="absolute right-2.5 bottom-2.5 flex">
          <ProviderLogo provider={s.provider} size={26} />
        </span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Link href={`/u/${s.host.username}`} aria-label={`Profil von ${s.host.name}`} className="relative z-10 shrink-0 rounded-full">
          <HostAvatar host={s.host} size={40} />
        </Link>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold group-hover:text-lilac">
            <Link href={`/s/${s.id}`} className="after:absolute after:inset-0">
              {s.isPrivate && <Lock role="img" aria-label="Privat" className="mr-1.5 mb-0.5 inline size-3.5 text-muted" />}
              {titled ? s.title : s.film.title}
            </Link>
          </h3>
          <p className="truncate text-sm text-muted">
            <StaffIcon role={s.host.role} />
            {s.host.name}
          </p>
          {s.next && (
            <p className="truncate text-sm text-muted">
              Danach <Clock iso={s.next.startsAt} /> {s.next.title}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

interface GridProps {
  sessions: SessionCardData[];
  /** Begrenzt auf so viele volle Reihen, wie gerade hineinpassen */
  rows?: 1 | 2;
  /** Zeigt den Namen des Jams statt des Films, wenn der Film schon feststeht */
  titled?: boolean;
}

export function SessionGrid({ sessions, rows, titled = false }: GridProps) {
  return (
    <div className="cards-box">
      <ul className="cards" data-rows={rows}>
        {(rows ? sessions.slice(0, rows * 5) : sessions).map((s) => (
          <li key={s.id} className="min-w-0">
            <SessionCard session={s} titled={titled} />
          </li>
        ))}
      </ul>
    </div>
  );
}
