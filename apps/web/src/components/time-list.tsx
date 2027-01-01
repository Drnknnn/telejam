import { StaffIcon } from "@flickmates/shared/react";
import Link from "next/link";
import { clockLabel, dayLabel } from "@/lib/days";
import type { SessionCardData } from "@/server/queries";
import { HostAvatar } from "./host-avatar";
import { JoinButton } from "./join-button";
import { ProviderLogo } from "./provider-logo";

interface Props {
  sessions: SessionCardData[];
  timeZone: string;
  joined: Set<string>;
  userId: string | undefined;
  /** Nennt den Tag in jeder Zeile, wenn er nicht schon in der Überschrift steht */
  withDay?: boolean;
}

/** Schlichte Liste mit der Uhrzeit vorn, wie im Fernsehprogramm. */
export function TimeList({ sessions, timeZone, joined, userId, withDay = false }: Props) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {sessions.map((s) => (
        <li key={s.id} className="group relative flex items-center gap-4 py-4 sm:gap-6">
          <div className="w-16 shrink-0 sm:w-28">
            {withDay && s.status !== "live" && <p className="truncate text-sm text-muted">{dayLabel(s.startsAt, timeZone)}</p>}
            {s.status === "live" ? (
              <p className="flex items-center gap-2 font-semibold">
                <span aria-hidden className="size-2.5 rounded-full bg-live" /> Live
              </p>
            ) : (
              <time dateTime={s.startsAt} className="display text-2xl tabular-nums sm:text-3xl">
                {clockLabel(s.startsAt, timeZone)}
              </time>
            )}
          </div>
          <span className="max-sm:hidden">
            <HostAvatar host={s.host} size={44} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-semibold group-hover:text-lilac">
              <Link href={`/s/${s.id}`} className="after:absolute after:inset-0">
                {s.film.title}
              </Link>
            </h3>
            <p className="truncate text-sm text-muted">
              <StaffIcon role={s.host.role} />
              {s.host.name}
            </p>
          </div>
          <span className="flex shrink-0 max-sm:hidden">
            <ProviderLogo provider={s.provider} size={26} />
          </span>
          <div className="relative z-10 flex shrink-0 justify-end sm:w-40">
            {s.status !== "planned" ? (
              <Link href={`/s/${s.id}`} className="btn btn-quiet">
                Zur Lobby
              </Link>
            ) : s.host.id === userId ? (
              <span className="text-sm text-muted">Dein Jam</span>
            ) : (
              <JoinButton sessionId={s.id} joined={joined.has(s.id)} className={joined.has(s.id) ? "" : "bg-raised! text-text! hover:bg-line!"} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
