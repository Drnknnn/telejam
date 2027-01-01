import { MAX_GUESTS, STAFF_COLORS, type ClientMessage, type RoomSnapshot } from "@flickmates/shared";
import { Avatar, RoleIcon } from "@flickmates/shared/react";
import { Mic } from "lucide-react";

/** Mehr Gesichter helfen niemandem, die Zahl steht darüber. */
const SHOWN = 24;

interface Props {
  room: RoomSnapshot;
  you: string;
  send: (message: ClientMessage) => unknown;
  usesPlugin: boolean;
}

export function Members({ room: { members, count, mods, staff = {}, guests, hostId, discord }, you, send, usesPlugin }: Props) {
  const canInvite = hostId === you && discord?.linked && guests.length < MAX_GUESTS;
  const guestOf = (id: string) => guests.find((g) => g.id === id);
  const talks = (id: string) => guestOf(id)?.asked === false;
  const rank = (m: { id: string; isHost: boolean }) => (m.isHost ? 0 : talks(m.id) ? 1 : staff[m.id] ? 2 : 3);
  const sorted = [...members].sort((a, b) => rank(a) - rank(b));
  return (
    <section aria-label="Zuschauer">
      <h2 className="mb-3 text-lg font-semibold">
        {count.all.toLocaleString("de-DE")} dabei{usesPlugin && <span className="font-normal text-muted"> · {count.plugin.toLocaleString("de-DE")} mit Plugin</span>}
      </h2>
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        {sorted.slice(0, SHOWN).map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar {...m} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold" style={{ color: staff[m.id] && STAFF_COLORS[staff[m.id]!] }}>
                <RoleIcon host={m.isHost} mod={mods.includes(m.id)} staff={staff[m.id]} guest={talks(m.id)} />
                {m.name}
              </span>
              {usesPlugin && !m.plugin && <span className="text-sm text-muted">ohne Plugin</span>}
            </span>
            {canInvite && !m.isHost && !guestOf(m.id) && (
              <button
                type="button"
                aria-label={`${m.name} mitreden lassen`}
                onClick={() => send({ type: "host.guest", userId: m.id, guest: true })}
                className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-sm font-semibold hover:bg-line"
              >
                <Mic aria-hidden className="size-3.5 text-lilac" /> Mitreden lassen
              </button>
            )}
          </li>
        ))}
      </ul>
      {count.all > SHOWN && <p className="mt-4 text-muted">und {(count.all - SHOWN).toLocaleString("de-DE")} weitere</p>}
    </section>
  );
}
