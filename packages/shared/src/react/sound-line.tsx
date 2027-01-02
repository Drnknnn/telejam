import type { ClientMessage, RoomSnapshot } from "../protocol";
import { heardGuests, listNames } from "./guest-ask";

interface Props {
  room: RoomSnapshot;
  you: string;
  send: (message: ClientMessage) => unknown;
}

/** Zeile neben dem Film: wer mitredet, oder dass der Ton des Hosts gerade fehlt. Spricht nur der Host, bleibt sie weg. */
export function SoundLine({ room, you, send }: Props) {
  const { discord } = room;
  const isHost = room.hostId === you;
  if (!discord || room.ban || (!isHost && !discord.hostLinked)) return null;
  const inside = discord.where === "room";
  const talks = room.guests.some((g) => g.id === you && !g.asked);
  const others = inside ? heardGuests(room, you) : [];
  const missing =
    inside && (isHost || discord.hostHere)
      ? null
      : inside || (!isHost && discord.where === "waiting")
        ? "Der Host ist gerade nicht in Discord"
        : isHost
          ? "Dich hört gerade niemand"
          : "Du hörst den Host nicht";
  const host = room.members.find((m) => m.isHost)?.name ?? "den Host";
  const text =
    missing ?? (isHost ? others.length > 0 && `Mit dir reden ${listNames(others)}` : talks ? "Du redest mit. Alle hören dich" : others.length > 0 && `Du hörst ${listNames([host, ...others])}`);
  if (!text) return null;
  const action = "shrink-0 cursor-pointer font-semibold text-lilac hover:underline";
  return (
    <div className={`flex items-center gap-2 border-b border-line px-3 py-2 text-xs ${missing ? "bg-violet-deep" : ""}`}>
      <p role="status" className="min-w-0 flex-1">
        {text}
      </p>
      {discord.linked && discord.where === "away" && (
        <a href={discord.url} target="_blank" rel="noreferrer" className={action}>
          Discord öffnen
        </a>
      )}
      {talks && inside && (
        <button type="button" onClick={() => send({ type: "guest.speak", speak: false })} className={action}>
          Aufhören
        </button>
      )}
    </div>
  );
}
