const NOISE = /\b(ganzer?|ganze[rns]?|kompletter?|komplett|voller?|volle|länge|film|filme|spielfilm|full|movie|deutsch|auf deutsch|kostenlos|gratis|in|hd|4k|stream|anschauen|streamen|neu)\b/gi;
const tidy = (text: string) => text.replace(/["„“”*]/g, "").replace(/\s+/g, " ").trim().replace(/^[-–—:|•\s]+|[-–—:|•\s]+$/g, "");

/** Mögliche Filmtitel aus dem Titel eines Videos, der wahrscheinlichste zuerst: „Loft – Tödliche Affären (Krimi, ganzer Film)“ */
export function titleGuesses(video: string): string[] {
  const main = tidy(video.split(/[([|•]/)[0] ?? "");
  const parts = main.split(/\s[-–—]\s/).map(tidy);
  // „The Fortress – epischer Historienfilm – Ganzer Film“: Nur die ersten zwei Teile können zum Titel gehören.
  const guesses = [parts.slice(0, 2).join(" - "), parts[0] ?? "", main.includes(": ") ? main.slice(main.indexOf(": ") + 2) : "", tidy(main.replace(NOISE, " "))];
  return [...new Set(guesses)].filter((g) => g.length > 1);
}

const plain = (text: string) => text.normalize("NFD").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");

/** „Loft“ und „Loft – Tödliche Affären“, aber nicht „Missing“ und „Missing Link“ */
const withSubtitle = (a: string, b: string) => {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  const main = plain(long.split(/\s[-–—]\s|:\s/)[0]!);
  return main.length > 3 && main === plain(short);
};

/** 2 = gleicher Titel, 1 = nur der Untertitel fehlt, 0 = anderer Titel */
export function rateTitle(film: { title: string; originalTitle: string }, guess: string) {
  const names = [film.title, film.originalTitle].filter((name) => plain(name).length > 1);
  return names.some((name) => plain(name) === plain(guess)) ? 2 : names.some((name) => withSubtitle(name, guess)) ? 1 : 0;
}

/** Wie gut passt ein Film zum Video? Der Titel allein genügt nicht, es gibt zu viele gleichnamige. */
export function rateFilm(film: { title: string; originalTitle: string; runtime: number | null }, guess: string, seconds: number) {
  const title = rateTitle(film, guess);
  // Im Fernsehen laufen Filme etwas schneller, und mancher Abspann fehlt.
  const time = !film.runtime ? 0 : Math.abs(film.runtime - seconds / 60) <= 3 + film.runtime * 0.06 ? 2 : -1;
  return { score: title * 2 + time, sure: title > 0 && time === 2 };
}
