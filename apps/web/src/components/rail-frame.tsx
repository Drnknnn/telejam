"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState } from "react";
import { RAIL_COOKIE } from "@/lib/rail";

/** Rahmen der Leiste. Er merkt sich im Cookie, ob sie eingeklappt ist, damit der Server sie gleich richtig ausliefert. */
export function RailFrame({ startsSmall, children }: { startsSmall: boolean; children: React.ReactNode }) {
  const [small, setSmall] = useState(startsSmall);
  const label = small ? "Leiste ausklappen" : "Leiste einklappen";
  const Icon = small ? PanelLeftOpen : PanelLeftClose;

  function toggle() {
    setSmall(!small);
    document.cookie = `${RAIL_COOKIE}=${small ? "wide" : "small"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <aside
      aria-label="Hosts"
      data-small={small || undefined}
      className="group/rail sticky top-16 hidden h-[calc(100dvh-4rem)] w-60 shrink-0 overflow-x-hidden overflow-y-auto border-r border-line p-2 [scrollbar-width:none] group-has-[[data-lobby]]/site:w-16 data-small:w-16 lg:block"
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!small}
        aria-label={label}
        title={label}
        className="absolute top-2 right-2 grid size-9 cursor-pointer place-items-center rounded-lg text-muted group-has-[[data-lobby]]/site:hidden group-data-small/rail:static group-data-small/rail:mx-auto hover:bg-panel hover:text-text"
      >
        <Icon className="size-5" />
      </button>
      {children}
    </aside>
  );
}
