import { ArrowDown, Clock, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { roomRank, STAFF_COLORS, type ClientMessage, type RoomSnapshot, type UserCard as Card } from "../protocol";
import type { RoomState } from "../state";
import { ModMenu, minutes } from "./mod-menu";
import { RoleIcon } from "./role-icon";
import { useBan } from "./use-ban";
import { UserCard, banLabel } from "./user-card";

interface Props {
  room: RoomSnapshot;
  you: string;
  card: Card | null;
  notice: RoomState["notice"];
  send: (message: ClientMessage) => unknown;
  disabled?: boolean;
  /** Adresse der Webseite, im Plugin nötig */
  origin?: string;
}

function Notice({ notice }: { notice: RoomState["notice"] }) {
  const [hidden, setHidden] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setHidden(notice.key), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!notice || notice.key === hidden) return null;
  return (
    <p role="status" className="bg-raised px-4 py-2 text-sm">
      {notice.text}
    </p>
  );
}

function hint({ modes }: RoomSnapshot) {
  if (modes.followersOnly) return "Nur Follower können schreiben";
  if (modes.delay) return `Erscheint nach ${modes.delay < 60 ? `${modes.delay} Sek.` : `${minutes(modes.delay)} Min.`}`;
  if (modes.slow) return `Alle ${modes.slow} Sek. eine Nachricht`;
  return "Nachricht schreiben";
}

export function Chat({ room, you, card, notice, send, disabled, origin }: Props) {
  const [text, setText] = useState("");
  const [atEnd, setAtEnd] = useState(true);
  const list = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<{ id: string; name: string; color: string } | null>(null);
  const closeCard = useCallback(() => setOpened(null), []);
  const ban = useBan(room.ban);
  const youHost = room.hostId === you;
  const staff = room.staff ?? {};
  const rank = (id: string) => roomRank(staff[id], id === room.hostId, room.mods.includes(id));
  const inTeam = rank(you) > 0;
  /** Nur bei Leuten, die weniger dürfen. Der Server prüft das noch einmal. */
  const canModerate = (id: string) => id !== you && rank(you) > rank(id);

  const colorOf = (m: { userId: string; color: string }) => (staff[m.userId] ? STAFF_COLORS[staff[m.userId]!] : m.color);

  const toEnd = () => list.current?.scrollTo({ top: list.current.scrollHeight });
  useEffect(() => {
    if (atEnd) toEnd();
  }, [room.messages, atEnd]);

  // Abgelehnte Nachrichten sollen nicht verloren gehen.
  useEffect(() => {
    if (notice?.draft) setText((t) => t || notice.draft!);
  }, [notice]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    send({ type: "chat", text: text.trim() });
    setText("");
    setAtEnd(true);
  };

  return (
    <section aria-label="Chat" className="relative flex min-h-0 flex-1 flex-col">
      <Notice notice={notice} />
      {opened && (
        <UserCard
          key={opened.id}
          who={opened}
          card={card?.id === opened.id ? card : null}
          room={room}
          you={you}
          send={send}
          origin={origin}
          onClose={closeCard}
        />
      )}
      <div
        ref={list}
        role="log"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          setAtEnd(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
        }}
        className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 py-3 text-sm leading-relaxed [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]"
      >
        {room.messages.length === 0 && (
          <p className="px-2 py-6 text-center text-muted">Noch ist es still. Sag Hallo.</p>
        )}
        {room.messages.map((m) => (
          <div key={m.id} className="group relative rounded-md px-2 py-1 break-words hover:bg-white/5">
            <button
              type="button"
              onClick={() => {
                setOpened({ id: m.userId, name: m.name, color: colorOf(m) });
                send({ type: "user.card", userId: m.userId });
              }}
              className={`cursor-pointer font-bold hover:underline ${m.pending ? "opacity-50" : ""}`}
              style={{ color: colorOf(m) }}
            >
              <RoleIcon host={m.isHost} mod={room.mods.includes(m.userId)} staff={staff[m.userId]} guest={room.guests.some((g) => g.id === m.userId && !g.asked)} />
              {m.name}
            </button>{" "}
            <span title={m.pending ? "Noch nicht für alle sichtbar" : undefined} className={m.pending ? "opacity-50" : ""}>
              {m.text}
            </span>
            {(m.userId === you || canModerate(m.userId)) && (
              <span className="absolute top-0.5 right-1 flex gap-1 rounded bg-raised opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                {m.userId !== you && m.userId !== room.hostId && (
                  <button
                    type="button"
                    title={`${m.name} für 10 Minuten sperren`}
                    aria-label={`${m.name} für 10 Minuten sperren`}
                    onClick={() => send({ type: "mod.ban", userId: m.userId, minutes: 10 })}
                    className="cursor-pointer p-1.5 text-muted hover:text-text"
                  >
                    <Clock className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  title="Nachricht löschen"
                  aria-label="Nachricht löschen"
                  onClick={() => send({ type: "chat.delete", id: m.id })}
                  className="cursor-pointer p-1.5 text-muted hover:text-text"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </span>
            )}
          </div>
        ))}
      </div>
      {!atEnd && (
        <button
          type="button"
          onClick={toEnd}
          className="absolute bottom-16 left-1/2 flex -translate-x-1/2 cursor-pointer items-center gap-1 rounded-full bg-lilac px-3 py-1 text-xs font-semibold text-plum"
        >
          <ArrowDown className="size-3.5" /> Neueste
        </button>
      )}
      {ban ? (
        <p className="border-t border-line px-4 py-5 text-center text-sm break-words text-muted">
          Du bist in diesem Chat {banLabel(ban)}. Grund: {ban.reason ?? "Verstoß gegen die Chatregeln"}.{" "}
          <a href={`${origin ?? ""}/nutzungsbedingungen#chatregeln`} target="_blank" rel="noreferrer" className="underline hover:text-text">
            Chatregeln
          </a>
        </p>
      ) : (
        <form method="post" onSubmit={submit} className="relative flex gap-2 border-t border-line p-3">
          {inTeam && <ModMenu modes={room.modes} isHost={youHost} send={send} origin={origin} />}
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            // Netflix und Prime reagieren sonst auf Leertaste und Pfeiltasten.
            onKeyDown={(e) => e.stopPropagation()}
            maxLength={400}
            disabled={disabled}
            aria-label="Nachricht"
            placeholder={disabled ? "Verbindung wird hergestellt …" : inTeam ? "Nachricht schreiben" : hint(room)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm text-text placeholder:text-muted focus:border-lilac focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Senden"
            disabled={disabled || !text.trim()}
            className="grid w-10 cursor-pointer place-items-center rounded-lg bg-lilac text-plum hover:bg-lilac-light disabled:cursor-default disabled:opacity-40"
          >
            <Send className="size-4" />
          </button>
        </form>
      )}
    </section>
  );
}
