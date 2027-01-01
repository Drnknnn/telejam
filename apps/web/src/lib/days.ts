export const DEFAULT_ZONE = "Europe/Berlin";

/** Die Zeitzone kommt aus einem Cookie, dort kann alles stehen. */
export function safeZone(zone: string | undefined): string {
  try {
    return zone ? new Intl.DateTimeFormat("de-DE", { timeZone: zone }).resolvedOptions().timeZone : DEFAULT_ZONE;
  } catch {
    return DEFAULT_ZONE;
  }
}

/** Kalendertag als JJJJ-MM-TT, days verschiebt ihn um ganze Tage. */
export function dayKey(at: Date | number, timeZone: string, days = 0): string {
  const key = new Date(at).toLocaleDateString("sv-SE", { timeZone });
  if (!days) return key;
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dayLabel(iso: string, timeZone: string, now = Date.now()): string {
  const date = new Date(iso);
  const day = dayKey(date, timeZone);
  if (day === dayKey(now, timeZone)) return "Heute";
  if (day === dayKey(now, timeZone, 1)) return "Morgen";
  return date.toLocaleDateString("de-DE", { timeZone, weekday: "long", day: "numeric", month: "long" });
}

export const clockLabel = (iso: string, timeZone: string) =>
  new Date(iso).toLocaleTimeString("de-DE", { timeZone, hour: "2-digit", minute: "2-digit" });
