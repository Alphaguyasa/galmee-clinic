import { describe, expect, it } from "vitest";
import { prescriptionLines } from "./prescription";

describe("prescriptionLines", () => {
  it("one medicine per line, own numbering and dashes removed", () => {
    expect(prescriptionLines("1. Amoxicillin 500 mg, 1 x 3, 7 days\r\n\n- Paracetamol 500 mg when needed\n2) ORS")).toEqual([
      "Amoxicillin 500 mg, 1 x 3, 7 days",
      "Paracetamol 500 mg when needed",
      "ORS",
    ]);
  });
  it("keeps a dose that starts the line", () => {
    expect(prescriptionLines("2 tablets Coartem twice a day")).toEqual(["2 tablets Coartem twice a day"]);
    expect(prescriptionLines("0.5 mg Dexamethasone")).toEqual(["0.5 mg Dexamethasone"]);
    expect(prescriptionLines("1.5 ml syrup")).toEqual(["1.5 ml syrup"]);
  });
  it("nothing written, nothing to print", () => expect(prescriptionLines(" \n ")).toEqual([]));
});
