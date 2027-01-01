import { describe, expect, it } from "vitest";
import { byViewers, matches, pickFeatured, type Jam, type Viewer } from "../apps/web/src/lib/browse";
import { dayKey, dayLabel, safeZone } from "../apps/web/src/lib/days";

const now = Date.parse("2026-12-31T20:00:00Z"); // 21 Uhr in Berlin
const hours = (n: number) => new Date(now + n * 3_600_000).toISOString();
const jam = (id: string, more: Partial<Jam> = {}): Jam => ({
  id,
  status: "planned",
  startsAt: hours(2),
  provider: "netflix",
  tags: [],
  viewers: 0,
  going: 0,
  host: { id: `host-${id}` },
  film: { title: `Film ${id}`, genres: ["Drama"] },
  ...more,
});
const live = (id: string, viewers: number, more: Partial<Jam> = {}) => jam(id, { status: "live", startsAt: hours(-1), viewers, ...more });
const viewer: Viewer = { followed: new Set(["host-b"]), timeZone: "Europe/Berlin", now };

describe("Tage", () => {
  it("richten sich nach der Zeitzone, auch über den Jahreswechsel", () => {
    expect(dayLabel(hours(2), "Europe/Berlin", now)).toBe("Heute");
    expect(dayLabel(hours(4), "Europe/Berlin", now)).toBe("Morgen");
    expect(dayLabel(hours(4), "America/New_York", now)).toBe("Heute");
    expect(dayKey(now, "Europe/Berlin", 1)).toBe("2027-01-01");
  });
  it("vertragen eine unsinnige Zeitzone im Cookie", () => {
    expect(safeZone("Quatsch/Nirgends")).toBe("Europe/Berlin");
    expect(safeZone(undefined)).toBe("Europe/Berlin");
    expect(safeZone("America/New_York")).toBe("America/New_York");
  });
});

describe("Filter beim Stöbern", () => {
  it("trennt nach Zeit, und Laufendes zählt nur als live", () => {
    const jams = [live("a", 5), jam("offen", { status: "open", startsAt: hours(0.2) }), jam("heute"), jam("morgen", { startsAt: hours(10) }), jam("fern", { startsAt: hours(200) })];
    const ids = (wann: Parameters<typeof matches>[1]["wann"]) => jams.filter((s) => matches(s, { wann }, viewer)).map((s) => s.id);
    expect(ids("live")).toEqual(["a"]);
    expect(ids("gleich")).toEqual(["offen"]);
    expect(ids("heute")).toEqual(["offen", "heute"]);
    expect(ids("morgen")).toEqual(["morgen"]);
    expect(ids("woche")).toEqual(["offen", "heute", "morgen"]);
    expect(ids("alle")).toHaveLength(5);
  });
  it("kombiniert Genre, Dienst, Stichwort und gefolgte Hosts", () => {
    const b = live("b", 1, { tags: ["Rewatch"] });
    expect(matches(b, { wann: "live", genre: "Drama", dienst: "netflix", tag: "Rewatch", gefolgt: "1" }, viewer)).toBe(true);
    expect(matches(b, { wann: "live", genre: "Horror" }, viewer)).toBe(false);
    expect(matches(b, { wann: "live", dienst: "prime" }, viewer)).toBe(false);
    expect(matches(live("a", 9), { wann: "live", gefolgt: "1" }, viewer)).toBe(false);
  });
});

describe("Karussell", () => {
  it("wechselt zwischen laufenden und geplanten Jams, gefolgte Hosts zuerst", () => {
    const picked = pickFeatured([live("a", 50), live("b", 3), jam("c", { going: 9 }), jam("d", { going: 2 })], viewer);
    expect(picked.map((s) => s.id)).toEqual(["b", "c", "a", "d"]);
  });
  it("füllt auf, wenn nichts läuft, und zeigt höchstens acht", () => {
    const planned = Array.from({ length: 12 }, (_, i) => jam(String(i)));
    expect(pickFeatured(planned, viewer)).toHaveLength(8);
    expect(pickFeatured([], viewer)).toEqual([]);
  });
  it("zeigt jeden Host und jeden Film nur einmal und nichts, was erst in Wochen kommt", () => {
    const host = { id: "x" };
    const film = { title: "Klaus", genres: [] };
    const picked = pickFeatured([live("a", 5, { host }), jam("b", { host }), jam("c", { film }), jam("d", { film }), jam("e", { startsAt: hours(400) })], viewer);
    expect(picked.map((s) => s.id)).toEqual(["a", "c"]);
  });
});

describe("Dauerkino", () => {
  const auto = (id: string, viewers = 0) => live(id, viewers, { auto: true });
  it("kommt nur ins Karussell, wenn es sonst nichts gibt", () => {
    const rest = { followed: new Set<string>(), now };
    expect(pickFeatured([auto("x"), auto("y", 3)], rest).map((s) => s.id)).toEqual(["y"]);
    expect(pickFeatured([auto("x", 9), jam("a")], rest).map((s) => s.id)).toEqual(["a"]);
  });
  it("steht beim Stöbern hinter echten Hosts", () => {
    expect([auto("x", 9), live("a", 1)].sort(byViewers).map((s) => s.id)).toEqual(["a", "x"]);
  });
});
