/** Auf der Seite und in Links heißen die Räume „Channels“, nur im Code bleibt es beim ersten Namen. */
const PREFIX = "channel-";
/** Alle Kennungen von Räumen, für Abfragen mit LIKE */
export const ANY_CINEMA = `${PREFIX}%`;

/** Gilt für Konto und Jam. Echte Kennungen sind zufällig und beginnen nie so. */
export const isDauerkino = (id: string) => id.startsWith(PREFIX);
export const cinemaId = (key: string) => PREFIX + key;

/** Feste Reihenfolge, damit die Räume beim Aktualisieren nicht die Plätze tauschen */
export const inProgrammeOrder = (a: { position: number }, b: { position: number }) => a.position - b.position;

/** Bilder der Räume, jedes liegt unter /dauerkino. Die Farbe steht hinter dem Zeichen. */
export const CINEMA_ICONS = {
  action: { label: "Blitz", color: "#f07f63" },
  komoedie: { label: "Lachen", color: "#f5d565" },
  mystery: { label: "Lupe", color: "#b07fdc" },
  abenteuer: { label: "Kompass", color: "#6fc7a4" },
  horror: { label: "Geist", color: "#a3a3ff" },
  romantik: { label: "Herz", color: "#f29bb7" },
  scifi: { label: "Rakete", color: "#6fb8e8" },
  familie: { label: "Popcorn", color: "#f5b565" },
  doku: { label: "Weltkugel", color: "#8fd06f" },
  klassiker: { label: "Filmklappe", color: "#d9d4c5" },
} as const;
export type CinemaIcon = keyof typeof CINEMA_ICONS;
export const iconPath = (icon: CinemaIcon) => `/dauerkino/${icon}.svg`;
export const isIcon = (picture: string): picture is CinemaIcon => Object.hasOwn(CINEMA_ICONS, picture);

/** Was der Server zum gewählten Bild braucht: das Zeichen oder die Bilddaten. null heißt, es bleibt beim gespeicherten. */
export const pictureOf = (image: string): string | null =>
  (Object.keys(CINEMA_ICONS) as CinemaIcon[]).find((icon) => iconPath(icon) === image) ?? (image.startsWith("data:image/") ? image : null);

const HOUR = 3_600_000;
/** Endet ein Film so kurz vor der vollen Stunde, beginnt der nächste erst eine Stunde später. */
const GAP = 15_000;

/** Filme beginnen nur zur vollen Stunde. */
export const nextStart = (after: number) => Math.ceil((after + GAP) / HOUR) * HOUR;

/** Wo ein Raum gerade steht */
export interface OnAir {
  /** Zuletzt begonnener Film und wann er endet */
  currentId: number | null;
  endsAt: number | null;
  /** Platz, an dem es weitergeht, falls dieser Film nicht mehr im Programm steht */
  cursor: number;
  /** In der Pause: wann der nächste Film beginnt */
  startsAt: number | null;
}

/** Das Programm ab dem nächsten Film. Nach dem letzten geht es von vorn los. */
export function afterCurrent<T extends { id: number | null }>(films: T[], { currentId, cursor }: Pick<OnAir, "currentId" | "cursor">): T[] {
  const current = currentId === null ? -1 : films.findIndex((f) => f.id === currentId);
  const start = current < 0 ? cursor : current + 1;
  return films.map((_, i) => films[(start + i) % films.length]!);
}

/** Wo es nach einer Änderung weitergeht, falls der laufende Film nicht mehr im Programm steht: beim Film nach ihm. */
export function cursorAfter(before: { id: number | null }[], after: { id: number | null }[], air: Pick<OnAir, "currentId" | "cursor">): number {
  // Lief hier noch nie etwas, beginnt das Programm oben.
  if (air.currentId === null) return 0;
  const following = afterCurrent(before, air).find((f) => f.id !== null && after.some((a) => a.id === f.id));
  return following ? after.findIndex((a) => a.id === following.id) : 0;
}

/** Wann die nächsten Filme beginnen. Gesperrte Videos fallen heraus, weil der Server sie überspringt. */
export function lineup<T extends { id: number | null; seconds: number; problem?: string | null }>(films: T[], air: OnAir, now: number): { film: T; startsAt: number }[] {
  let at = air.startsAt ?? nextStart(Math.max(now, air.endsAt ?? 0));
  return afterCurrent(films, air)
    .filter((f) => !f.problem)
    .map((film) => {
      const startsAt = at;
      at = nextStart(at + film.seconds * 1000);
      return { film, startsAt };
    });
}
