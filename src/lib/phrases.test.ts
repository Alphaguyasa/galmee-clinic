import { describe, expect, it } from "vitest";
import { addLine, usualLines } from "./phrases";

describe("lines a doctor writes often", () => {
  it("offers what is in two notes or more, most used first, in the newest spelling", () => {
    const notes = ["1. Paracetamol 500 mg  1x3\n- Rest and fluids", "PARACETAMOL 500 mg 1x3\nCome back in 3 days", "paracetamol 500 mg 1x3\nrest and fluids", null, "Once only"];
    expect(usualLines(notes)).toEqual(["Paracetamol 500 mg 1x3", "Rest and fluids"]);
  });
  it("counts a line once per note, and leaves out scraps and stories", () => {
    expect(usualLines(["ok\nok", "ok", "Rest\nRest", "x".repeat(121), "x".repeat(121)])).toEqual([]);
    expect(usualLines(["Rest", "Rest", "Fluids", "Fluids"], 1)).toEqual(["Rest"]);
  });
  it("adds a line under the text, never twice", () => {
    expect(addLine("", "Rest")).toBe("Rest");
    expect(addLine("Fluids\n", "Rest")).toBe("Fluids\nRest");
    expect(addLine("1. rest\nFluids", "Rest")).toBe("1. rest\nFluids");
  });
});
