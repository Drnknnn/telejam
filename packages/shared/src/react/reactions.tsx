import { REACTIONS, type Ban, type ClientMessage } from "../protocol";
import type { FloatingReaction } from "../state";
import { useBan } from "./use-ban";

interface BarProps {
  ban: Ban | null;
  send: (message: ClientMessage) => unknown;
  disabled?: boolean;
}

export function ReactionBar({ ban, send, disabled }: BarProps) {
  const banned = Boolean(useBan(ban));
  return (
    <div role="group" aria-label="Reaktionen" className="flex justify-between gap-0.5 px-2 py-1.5">
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          disabled={disabled || banned}
          onClick={() => send({ type: "reaction", emoji })}
          className="flex-1 cursor-pointer rounded-md py-1 text-lg transition-transform hover:bg-white/10 active:scale-75 disabled:pointer-events-none disabled:opacity-40"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function ReactionLayer({ reactions }: { reactions: FloatingReaction[] }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      {reactions.map((r) => (
        <span key={r.key} style={{ left: `${5 + r.left * 0.85}%` }} className="absolute bottom-2 animate-float text-3xl">
          {r.emoji}
        </span>
      ))}
    </div>
  );
}
