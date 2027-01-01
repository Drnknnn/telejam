"use client";

import { Check } from "lucide-react";
import { useOptimistic } from "react";
import { toggleJoinAction } from "@/app/actions";

/** Zusage zu einem geplanten Jam, ohne die Seite zu wechseln. */
export function JoinButton({ sessionId, joined, className }: { sessionId: string; joined: boolean; className: string }) {
  const [shown, flip] = useOptimistic<boolean, void>(joined, (now) => !now);
  return (
    <form
      action={async () => {
        flip();
        await toggleJoinAction(sessionId);
      }}
    >
      <button aria-pressed={shown} className={`btn ${shown ? "btn-quiet" : "btn-primary"} ${className}`}>
        {shown && <Check aria-hidden className="size-4" />}
        {shown ? "Du bist dabei" : "Ich bin dabei"}
      </button>
    </form>
  );
}
