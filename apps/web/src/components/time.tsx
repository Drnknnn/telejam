"use client";

import { useSyncExternalStore } from "react";
import { clockLabel, dayLabel, DEFAULT_ZONE } from "@/lib/days";

const noop = () => () => {};

/** Zeitzone des Besuchers. Der Server rechnet bis zur Übernahme mit deutscher Zeit. */
export function useTimeZone() {
  return useSyncExternalStore(
    noop,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => DEFAULT_ZONE,
  );
}

/** Nur die Uhrzeit, für alles, was in den nächsten Stunden beginnt */
export function Clock({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {clockLabel(iso, timeZone)}
    </time>
  );
}

export function When({ iso }: { iso: string }) {
  const timeZone = useTimeZone();
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {dayLabel(iso, timeZone)}, {clockLabel(iso, timeZone)} Uhr
    </time>
  );
}
