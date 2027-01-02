import type { ClientMessage, RoomSnapshot } from "@flickmates/shared";
import { heardGuests, listNames } from "@flickmates/shared/react";
import { Headphones, Mic } from "lucide-react";

interface Props {
  room: RoomSnapshot;
  you: string;
  hostName: string;
  send: (message: ClientMessage) => unknown;
  onSetup: () => void;
}

function textFor(room: RoomSnapshot, you: string, hostName: string): [string, string] {
  const { where, hostHere, hostLinked } = room.discord!;
  if (room.ban) return ["Kein Ton", "Du bist in diesem Kanal gesperrt und kommst deshalb nicht in den Raum."];
  if (room.hostId === you) {
    if (where === "room") return ["Dein Raum ist offen", "Alle im Discord-Raum hören dich."];
    return where === "waiting" ? ["Dein Raum öffnet sich", "Gleich bist du drin."] : ["Dich hört noch niemand", "Sobald du in Discord bist, öffnet sich dein Raum."];
  }
  if (!hostLinked) return ["Noch kein Ton", `${hostName} hat Discord noch nicht verbunden.`];
  if (where === "waiting") return ["Du bist startklar", `Sobald ${hostName} da ist, kommst du automatisch in den Raum.`];
  const talks = room.guests.some((g) => g.id === you && !g.asked);
  if (where === "away") return talks ? ["Dich hört noch niemand", "Komm in den Discord-Raum, um mitzureden."] : ["Du hörst noch nichts", `Komm in den Discord-Raum, um ${hostName} zu hören.`];
  const heard = [...(hostHere ? [hostName] : []), ...heardGuests(room, you)];
  const missing = `${hostName} ist gerade nicht im Discord-Raum.`;
  if (talks) return ["Du redest mit", hostHere ? "Alle im Discord-Raum hören dich." : missing];
  return [heard.length ? `Du hörst ${listNames(heard)}` : "Kein Ton", hostHere ? "Über deinen Discord-Raum zu diesem Jam." : missing];
}

/** Stand des Tons in der Lobby und wer mitredet. Einrichten geht im Popup. */
export function DiscordBox({ room, you, hostName, send, onSetup }: Props) {
  const discord = room.discord!;
  const isHost = room.hostId === you;
  const talks = room.guests.some((g) => g.id === you && !g.asked);
  const [title, text] = textFor(room, you, hostName);
  const Icon = isHost || talks ? Mic : Headphones;
  return (
    <section aria-label="Discord" className="rounded-xl bg-panel p-4">
      <div className="flex flex-wrap items-center gap-4">
        <Icon aria-hidden className="size-6 shrink-0 text-lilac" />
        <p role="status" className="min-w-52 flex-1">
          <strong className="block">{title}</strong>
          <span className="text-sm text-muted">{text}</span>
        </p>
        {talks && (
          <button type="button" onClick={() => send({ type: "guest.speak", speak: false })} className="btn btn-quiet">
            Nicht mehr mitreden
          </button>
        )}
        {discord.where === "away" && !room.ban && (isHost || discord.hostLinked) && (
          <button type="button" onClick={onSetup} className="btn btn-primary">
            Ton einrichten
          </button>
        )}
      </div>
      {isHost && room.guests.length > 0 && (
        <ul aria-label="Gäste" className="mt-4 divide-y divide-line border-t border-line">
          {room.guests.map((g) => (
            <li key={g.id} className="flex items-center gap-3 py-2 last:pb-0">
              <p className="min-w-0 flex-1">
                <strong className="block truncate">{g.name}</strong>
                <span className="text-sm text-muted">
                  {g.asked ? "Hat noch nicht geantwortet" : discord.guestsHere.includes(g.id) ? "Redet mit" : "Darf mitreden, ist aber nicht im Discord-Raum"}
                </span>
              </p>
              <button type="button" onClick={() => send({ type: "host.guest", userId: g.id, guest: false })} className="btn btn-quiet">
                {g.asked ? "Anfrage zurückziehen" : "Mitreden beenden"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
