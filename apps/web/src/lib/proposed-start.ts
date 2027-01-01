const pad = (n: number) => String(n).padStart(2, "0");
export const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Zur besten Sendezeit. Ist es dafür heute zu spät, dann morgen, denn für gleich gibt es „Sofort“. */
export const PRIME_TIME = "20:15";
const LEAD = 30 * 60_000;

export function proposedDate(now: Date): string {
  const [hours, minutes] = PRIME_TIME.split(":").map(Number);
  const start = new Date(now);
  start.setHours(hours!, minutes!, 0, 0);
  if (start.getTime() - now.getTime() < LEAD) start.setDate(start.getDate() + 1);
  return localDate(start);
}
