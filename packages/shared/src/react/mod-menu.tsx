import { Shield } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DELAYS, type ChatModes, type ClientMessage } from "../protocol";

const SLOW = [
  [0, "Aus"],
  [10, "10 s"],
  [30, "30 s"],
  [60, "1 Min."],
] as const;

/** 90 → 1:30 */
export const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

interface Props {
  modes: ChatModes;
  isHost: boolean;
  send: (message: ClientMessage) => unknown;
  origin?: string;
}

/** Regeln für den ganzen Chat, sichtbar für Host und Mods. */
export function ModMenu({ modes, isHost, send, origin = "" }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  /** Leeren braucht einen zweiten Klick. confirm() ist im Plugin gesperrt. */
  const [sure, setSure] = useState(false);
  const close = () => ref.current?.removeAttribute("open");
  const set = (change: Partial<ChatModes>) => send({ type: "mod.modes", ...modes, ...change });
  const on = modes.slow > 0 || modes.followersOnly || modes.delay > 0;

  useEffect(() => {
    const outside = (e: Event) => ref.current?.contains(e.target as Node) || close();
    const escape = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <details ref={ref} onToggle={() => setSure(false)}>
      <summary
        aria-label="Moderation"
        title="Moderation"
        className={`grid h-full w-9 cursor-pointer list-none place-items-center rounded-lg hover:text-text [&::-webkit-details-marker]:hidden ${on ? "text-lilac" : "text-muted"}`}
      >
        <Shield className="size-5" />
      </summary>
      <div className="absolute inset-x-2 bottom-full z-10 mb-2 space-y-4 rounded-xl border border-line bg-raised p-4 text-sm shadow-2xl">
        <fieldset>
          <legend className="font-semibold">Anti-Spoiler</legend>
          <p className="mb-1.5 text-muted">Nachrichten erscheinen später. Host und Mods sehen sie sofort.</p>
          <div className="segment flex">
            {DELAYS.map((seconds) => (
              <button key={seconds} type="button" aria-current={modes.delay === seconds || undefined} onClick={() => set({ delay: seconds })} className="choice flex-1 px-0">
                {seconds ? minutes(seconds) : "Aus"}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 font-semibold">Langsamer Modus</legend>
          <div className="segment">
            {SLOW.map(([seconds, label]) => (
              <button key={seconds} type="button" aria-current={modes.slow === seconds || undefined} onClick={() => set({ slow: seconds })} className="choice">
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 font-semibold">Wer darf schreiben?</legend>
          <div className="segment">
            {[false, true].map((only) => (
              <button key={String(only)} type="button" aria-current={modes.followersOnly === only || undefined} onClick={() => set({ followersOnly: only })} className="choice">
                {only ? "Nur Follower" : "Alle"}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 font-semibold text-lilac">
          <button
            type="button"
            onClick={() => {
              if (!sure) return setSure(true);
              send({ type: "mod.clear" });
              close();
            }}
            className="cursor-pointer hover:underline"
          >
            {sure ? "Wirklich alles entfernen?" : "Chat leeren"}
          </button>
          {isHost && (
            <a href={`${origin}/moderation`} target="_blank" rel="noreferrer" className="hover:underline">
              Mods und Sperren
            </a>
          )}
        </div>
      </div>
    </details>
  );
}
