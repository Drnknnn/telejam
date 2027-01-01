import { Mic } from "lucide-react";
import type { ClientMessage, RoomSnapshot } from "../protocol";

/** ["Mara", "Timo"] → Mara und Timo */
export const listNames = (names: string[]) => new Intl.ListFormat("de").format(names);

/** Namen der Gäste, die man gerade hört, ohne einen selbst */
export const heardGuests = (room: RoomSnapshot, you: string) =>
  room.guests.filter((g) => !g.asked && g.id !== you && room.discord?.guestsHere.includes(g.id)).map((g) => g.name);

interface Props {
  room: RoomSnapshot;
  you: string;
  send: (message: ClientMessage) => unknown;
  /** Adresse der Webseite, im Plugin nötig */
  origin?: string;
  className?: string;
}

/** Anfrage des Hosts zum Mitreden. Erst mit dem Annehmen ist man für alle zu hören. */
export function GuestAsk({ room, you, send, origin, className = "" }: Props) {
  if (!room.guests.some((g) => g.id === you && g.asked)) return null;
  const host = room.members.find((m) => m.isHost)?.name ?? "Der Host";
  const linked = room.discord?.linked;
  const main = "cursor-pointer rounded-full bg-lilac px-4 py-2 text-sm font-semibold text-plum hover:bg-lilac-light";
  return (
    <section role="alertdialog" aria-label="Anfrage zum Mitreden" className={`border-lilac bg-violet-deep p-4 ${className}`}>
      <div className="flex items-start gap-3">
        <Mic aria-hidden className="mt-0.5 size-5 shrink-0 text-lilac" />
        <p className="min-w-0 text-sm">
          <strong className="block text-base">{host} lädt dich zum Mitreden ein</strong>
          {linked ? "Nimmst du an, hören dich alle im Discord-Raum." : "Zum Mitreden brauchst du Discord. Verbinde es einmal und nimm dann an."}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 pl-8">
        {linked ? (
          <button type="button" onClick={() => send({ type: "guest.speak", speak: true })} className={main}>
            Mitreden
          </button>
        ) : (
          <a href={`${origin ?? ""}/discord/verbinden?next=/s/${room.sessionId}`} target={origin && "_blank"} rel="noreferrer" className={main}>
            Discord verbinden
          </a>
        )}
        <button
          type="button"
          onClick={() => send({ type: "guest.speak", speak: false })}
          className="cursor-pointer rounded-full px-4 py-2 text-sm font-semibold hover:bg-white/10"
        >
          Nein danke
        </button>
      </div>
    </section>
  );
}
