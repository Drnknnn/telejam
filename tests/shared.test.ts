import { describe, expect, it } from "vitest";
import { ServerClock, correction, countdownMs, expectedPosition, parseFilmLink, parsePlaylist } from "../packages/shared/src";

describe("Film-Links", () => {
  it.each([
    ["https://www.netflix.com/watch/81458416?trackId=1", "https://www.netflix.com/watch/81458416"],
    ["https://www.netflix.com/de-en/title/81458416", "https://www.netflix.com/watch/81458416"],
    ["https://www.netflix.com/browse?jbv=81458416", "https://www.netflix.com/watch/81458416"],
    ["https://www.amazon.de/gp/video/detail/B00TEST123/ref=x", "https://www.amazon.de/gp/video/detail/B00TEST123?autoplay=1"],
    ["https://www.primevideo.com/region/eu/detail/0ABCDEFGHIJKLMNOPQRSTUVWXY/ref=x", "https://www.primevideo.com/detail/0ABCDEFGHIJKLMNOPQRSTUVWXY?autoplay=1"],
    ["https://www.youtube.com/watch?v=bB9zAcIEgGc&t=90s", "https://www.youtube.com/watch?v=bB9zAcIEgGc"],
    ["https://m.youtube.com/watch?list=PL1&v=bB9zAcIEgGc", "https://www.youtube.com/watch?v=bB9zAcIEgGc"],
    ["https://youtu.be/bB9zAcIEgGc?si=abc", "https://www.youtube.com/watch?v=bB9zAcIEgGc"],
    ["https://www.youtube.com/embed/bB9zAcIEgGc", "https://www.youtube.com/watch?v=bB9zAcIEgGc"],
  ])("erkennt %s", (input, url) => expect(parseFilmLink(input)?.url).toBe(url));

  it.each([
    "https://www.netflix.com/browse",
    "https://netflix.com.evil.example/watch/81458416",
    "https://evil.example/www.netflix.com/watch/81458416",
    "https://www.youtube.com/@netzkino",
    "https://youtube.com.evil.example/watch?v=bB9zAcIEgGc",
    "https://youtu.be/zu-kurz",
    "javascript:alert(1)",
    "kein link",
  ])("lehnt %s ab", (input) => expect(parseFilmLink(input)).toBeNull());
});

describe("Sync-Berechnung", () => {
  const playing = { started: true, playing: true, position: 10, at: 1000 };

  it("läuft mit der Serverzeit weiter und steht bei Pause", () => {
    expect(expectedPosition(playing, 4000)).toBe(13);
    expect(expectedPosition({ ...playing, playing: false }, 4000)).toBe(10);
  });

  it("zählt herunter, solange der Start in der Zukunft liegt", () => {
    expect(expectedPosition(playing, 0)).toBe(10);
    expect(countdownMs({ ...playing, position: 0 }, 400)).toBe(600);
    expect(countdownMs(playing, 400)).toBe(0);
    expect(countdownMs({ ...playing, position: 0 }, 5000)).toBe(0);
  });

  it("wählt je nach Abweichung nichts, Tempo oder Sprung", () => {
    expect(correction(10, 10.09)).toEqual({ type: "none" });
    expect(correction(10, 11)).toEqual({ type: "rate", rate: 1.06 });
    expect(correction(11, 10)).toEqual({ type: "rate", rate: 0.94 });
    expect(correction(10, 10.09, true).type).toBe("rate");
    expect(correction(10, 20)).toEqual({ type: "seek", to: 20 });
  });

  it("nimmt für die Uhr die Messung mit der kürzesten Laufzeit", () => {
    const clock = new ServerClock();
    clock.add(0, 5000, 1000);
    clock.add(2000, 7010, 2020);
    expect(clock.offset).toBe(5000);
  });
});

it("erkennt Playlists, aber keine Mixe und privaten Listen", () => {
  const list = "PLfEblejE-l3k86gLKEU743MP-3iT4lWFm";
  expect(parsePlaylist(`https://www.youtube.com/playlist?list=${list}`)).toBe(list);
  expect(parsePlaylist(` https://youtu.be/bB9zAcIEgGc?list=${list}`)).toBe(list);
  for (const no of ["https://www.youtube.com/watch?v=bB9zAcIEgGc&list=RDbB9zAcIEgGc", "https://www.youtube.com/playlist?list=WL", `https://fremd.example/playlist?list=${list}`, list])
    expect(parsePlaylist(no)).toBeNull();
});
