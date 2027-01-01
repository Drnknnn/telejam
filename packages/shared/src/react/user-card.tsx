import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BAN_LENGTHS, MAX_GUESTS, roomRank, type Ban, type ClientMessage, type RoomSnapshot, type UserCard as Card } from "../protocol";
import { Avatar } from "./avatar";
import { RoleIcon, StaffBadge } from "./role-icon";

const day = (at: number) => new Date(at).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
const moment = (at: number) =>
  new Date(at).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const banLabel = (ban: Ban) => (ban.until === null ? "dauerhaft gesperrt" : `gesperrt bis ${moment(ban.until)}`);

interface Props {
  who: { id: string; name: string; color: string };
  /** Fehlt, solange die Antwort des Servers aussteht. */
  card: Card | null;
  room: RoomSnapshot;
  you: string;
  send: (message: ClientMessage) => unknown;
  /** Adresse der Webseite, im Plugin nötig */
  origin?: string;
  onClose: () => void;
}

/** Infos zu einer Person aus dem Chat. Host und Mods sehen dazu den Verlauf und können sperren. */
export function UserCard({ who, card, room, you, send, origin = "", onClose }: Props) {
  const [reason, setReason] = useState("");
  const close = useRef<HTMLButtonElement>(null);
  const isHost = room.hostId === who.id;
  const isMod = room.mods.includes(who.id);
  const hostName = room.members.find((m) => m.id === room.hostId)?.name ?? "dem Host";
  const history = card?.history;
  const staff = room.staff ?? {};
  const rank = (id: string) => roomRank(staff[id], id === room.hostId, room.mods.includes(id));
  const canBan = !isHost && who.id !== you && rank(you) > rank(who.id);
  const guest = room.guests.find((g) => g.id === who.id);
  // In großen Runden kennt der Browser nicht alle. Ob jemand noch da ist, prüft dann der Server.
  const maybeHere = room.count.all > room.members.length || room.members.some((m) => m.id === who.id);
  const canInvite = room.discord?.linked && !history?.ban && room.guests.length < MAX_GUESTS && maybeHere;

  useEffect(() => {
    close.current?.focus();
    const escape = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);

  const link = "cursor-pointer font-semibold text-lilac hover:underline";
  return (
    <div
      role="dialog"
      aria-label={`Infos zu ${who.name}`}
      className="absolute inset-x-2 top-2 z-20 max-h-[calc(100%-1rem)] overflow-y-auto rounded-xl border border-line bg-raised p-4 text-sm shadow-2xl [scrollbar-width:thin]"
    >
      <button ref={close} type="button" onClick={onClose} aria-label="Schließen" className="absolute top-2 right-2 cursor-pointer rounded-md p-2 text-muted hover:text-text">
        <X className="size-4" />
      </button>
      <div className="flex items-center gap-3 pr-8">
        <Avatar name={who.name} color={who.color} image={card?.image ?? null} size={52} />
        <div className="min-w-0">
          <p className="truncate text-base font-bold">
            <RoleIcon host={isHost} mod={isMod} staff={staff[who.id]} guest={guest?.asked === false} className="size-4" />
            {who.name}
          </p>
          {card && (
            <a href={`${origin}/u/${card.username}`} target="_blank" rel="noreferrer" className={`block truncate ${link}`}>
              @{card.username}
            </a>
          )}
        </div>
      </div>

      {staff[who.id] && (
        <p className="mt-3">
          <StaffBadge role={staff[who.id]} />
        </p>
      )}

      {card && (
        <p className="mt-3 text-muted">
          Dabei seit {day(card.createdAt)}
          {!isHost && (
            <>
              <br />
              {card.follows ? `Folgt ${hostName}${card.followsSince ? ` seit ${day(card.followsSince)}` : ""}` : `Folgt ${hostName} nicht`}
            </>
          )}
        </p>
      )}

      {history && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          {history.ban ? (
            <div>
              <p className="font-semibold">Ist {banLabel(history.ban)}</p>
              <p className="text-muted">
                {history.ban.by && `Von ${history.ban.by}`}
                {history.ban.reason && `${history.ban.by ? ": " : ""}${history.ban.reason}`}
              </p>
              <button type="button" onClick={() => send({ type: "mod.unban", userId: who.id })} className={`mt-1 ${link}`}>
                Sperre aufheben
              </button>
            </div>
          ) : canBan && (
            <fieldset>
              <legend className="font-semibold">Im Chat sperren</legend>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {BAN_LENGTHS.map(({ minutes, label }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => send({ type: "mod.ban", userId: who.id, minutes, reason })}
                    className="cursor-pointer rounded-lg bg-line py-1.5 font-semibold hover:bg-live hover:text-white"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
                maxLength={200}
                aria-label="Grund"
                placeholder="Grund, sieht auch die Person"
                className="mt-2 w-full rounded-lg border border-line bg-ink px-3 py-1.5 placeholder:text-muted focus:border-lilac focus:outline-none"
              />
            </fieldset>
          )}

          <div>
            <p className="font-semibold">
              {history.messages.toLocaleString("de-DE")} {history.messages === 1 ? "Nachricht" : "Nachrichten"} · {history.bans}{" "}
              {history.bans === 1 ? "Sperre" : "Sperren"}
            </p>
            {history.recent.length > 0 && (
              <ul className="mt-1.5 max-h-36 space-y-1 overflow-y-auto [scrollbar-width:thin]">
                {history.recent.map((m) => (
                  <li key={m.id} className="break-words">
                    <span className="mr-1.5 text-xs text-muted tabular-nums">{moment(m.at)}</span>
                    <span className={m.deleted ? "text-muted line-through" : ""}>{m.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {room.hostId === you && (
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {(guest || canInvite) && (
                <button type="button" onClick={() => send({ type: "host.guest", userId: who.id, guest: !guest })} className={link}>
                  {!guest ? "Mitreden lassen" : guest.asked ? "Anfrage zurückziehen" : "Mitreden beenden"}
                </button>
              )}
              <button type="button" onClick={() => send({ type: "host.mod", userId: who.id, mod: !isMod })} className={link}>
                {isMod ? "Modrechte entziehen" : "Zum Mod machen"}
              </button>
            </div>
          )}
        </div>
      )}

      {card && staff[you] && (
        <a href={`${origin}/verwaltung/konten/${card.username}`} target="_blank" rel="noreferrer" className={`mt-4 mr-4 inline-block ${link}`}>
          Konto verwalten
        </a>
      )}
      {card && who.id !== you && (
        <a
          href={`${origin}/melden?nutzer=${card.username}&session=${room.sessionId}`}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-block text-muted hover:text-text hover:underline"
        >
          Melden
        </a>
      )}
    </div>
  );
}
