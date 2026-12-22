import { describe, expect, it } from "vitest";
import { restDays, restUntil } from "./certificate";

describe("restDays", () => {
  it("takes whole days in range and nothing else", () => {
    expect(["3", " 60 ", "0", "61", "2.5", "-1", "", "three"].map(restDays)).toEqual([3, 60, null, null, null, null, null, null]);
  });
});

describe("restUntil", () => {
  it("counts the first day", () => {
    expect(restUntil("2026-12-22", 1)).toBe("2026-12-22");
    expect(restUntil("2026-12-30", 5)).toBe("2027-01-03");
  });
});
