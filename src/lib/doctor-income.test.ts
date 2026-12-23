import { describe, expect, it } from "vitest";
import { incomeByDoctor, shareOf } from "./doctor-income";

const line = (kind: string, lineTotal: number, reversed = false) => ({ kind, lineTotal, reversed });

describe("income by doctor", () => {
  const rows = incomeByDoctor([
    { doctorId: "a", paidTotal: 300.1, debtPosted: 0, lines: [line("consultation", 200.1), line("lab", 100), line("procedure", 500, true)] },
    { doctorId: null, paidTotal: 900, debtPosted: 0, lines: [line("lab", 900)] },
    { doctorId: "b", paidTotal: 100, debtPosted: 400, lines: [line("procedure", 450), line("something new", 50)] },
    { doctorId: "a", paidTotal: 200.2, debtPosted: 0, lines: [line("consultation", 200.2)] },
  ]);
  it("adds up per doctor, without struck out services, visits without a doctor last", () => {
    expect(rows.map((r) => [r.doctorId, r.visits, r.billed, r.paid, r.credit])).toEqual([["a", 2, 500.3, 500.3, 0], ["b", 1, 500, 100, 400], [null, 1, 900, 900, 0]]);
    expect(rows[1].kinds).toEqual({ consultation: 0, lab: 0, procedure: 450, other: 50 });
  });
  it("works out a share of the chosen services", () => {
    expect(shareOf(rows[0], ["consultation"], "40")).toBe(160.12);
    expect(shareOf(rows[0], ["consultation", "lab"], "12,5")).toBe(62.54);
    expect(shareOf(rows[0], [], "40")).toBe(0);
    expect([shareOf(rows[0], ["lab"], "101"), shareOf(rows[0], ["lab"], ""), shareOf(rows[0], ["lab"], "abc")]).toEqual([null, null, null]);
  });
});
