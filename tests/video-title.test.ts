import { expect, it } from "vitest";
import { rateFilm, titleGuesses } from "../apps/web/src/lib/video-title";

it.each([
  ["Tell Me How I Die (HORROR THRILLER ganzer Film Deutsch, 4K)", "Tell Me How I Die"],
  ["Loft – Tödliche Affären (Krimi in ganzer Länge auf Deutsch)", "Loft - Tödliche Affären"],
  ["The Fortress - epischer Historienfilm - Ganzer Film kostenlos in HD bei Moviedome", "The Fortress"],
  ["Agatha Christie: Mord im Orient-Express (ganzer Krimi)", "Mord im Orient-Express"],
  ["DER MONDMANN | Ganzer Film | Deutsch", "DER MONDMANN"],
  ["Congo Ganzer Film Deutsch", "Congo"],
])("findet in „%s“ den Titel", (video, title) => expect(titleGuesses(video)).toContain(title));

it("kommt mit Titeln ohne Filmnamen zurecht", () => expect(titleGuesses("(Ganzer Film)")).toEqual([]));

it("ist nur sicher, wenn Titel und Länge passen", () => {
  const film = { title: "Der Mondmann", originalTitle: "Man on the Moon", runtime: 119 };
  const rate = (guess: string, minutes: number, runtime: number | null = 119) => rateFilm({ ...film, runtime }, guess, minutes * 60);
  expect(rate("DER MONDMANN!", 114).sure).toBe(true);
  expect(rate("man on the moon", 119).sure).toBe(true);
  expect(rate("Der Mondmann - Komödie", 119).sure).toBe(true);
  expect(rate("Der Mondmann", 90).sure).toBe(false);
  expect(rate("Der Mondmann", 119, null).sure).toBe(false);
  expect(rate("Ganz anderer Film", 119).sure).toBe(false);
  expect(rateFilm({ title: "Mister Link", originalTitle: "Missing Link", runtime: 93 }, "Missing", 93 * 60).sure).toBe(false);
  expect(rateFilm({ title: "Loft", originalTitle: "Loft", runtime: 118 }, "Loft - Tödliche Affären", 110 * 60).sure).toBe(true);
  expect(rate("Der Mondmann", 119).score).toBeGreaterThan(rate("Der Mondmann: Extra", 119).score);
});
