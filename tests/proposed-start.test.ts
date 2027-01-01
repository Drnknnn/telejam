import { describe, expect, it } from "vitest";
import { proposedDate } from "../apps/web/src/lib/proposed-start";

const at = (day: number, hours: number, minutes: number, month = 5) => proposedDate(new Date(2026, month, day, hours, minutes));

describe("Terminvorschlag", () => {
  it("nimmt heute, solange noch genug Zeit bleibt", () => {
    expect(at(10, 9, 0)).toBe("2026-06-10");
    expect(at(10, 19, 45)).toBe("2026-06-10");
  });
  it("nimmt sonst morgen", () => {
    expect(at(10, 19, 46)).toBe("2026-06-11");
    expect(at(10, 20, 15)).toBe("2026-06-11");
    expect(at(10, 23, 59)).toBe("2026-06-11");
  });
  it("kommt über den Jahreswechsel", () => {
    expect(at(31, 21, 40, 11)).toBe("2027-01-01");
  });
});
