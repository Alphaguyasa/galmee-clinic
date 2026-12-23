import { describe, expect, it } from "vitest";
import { statementLines } from "./statement";

describe("statementLines", () => {
  it("keeps a running balance and ignores unknown row types", () => {
    const r = statementLines([
      { type: "debt", amount: "185.00", created_at: "a" },
      { type: "repayment", amount: 100, created_at: "b" },
      { type: "adjustment", amount: 999, created_at: "c" },
      { type: "debt", amount: 40.1, created_at: "d" },
    ]);
    expect(r.balance).toBe(125.1);
    expect(r.lines.map((l) => l.balanceAfter)).toEqual([185, 85, 125.1]);
  });
  it("is zero with no rows", () => expect(statementLines([])).toEqual({ lines: [], balance: 0 }));
  it("marks the debt of a corrected bill and the line that takes it back", () => {
    const r = statementLines([
      { id: "1", type: "debt", amount: 50, created_at: "2026-12-01T08:00:00Z", ref_table: "cl_visits" },
      { id: "2", type: "debt", amount: 200, created_at: "2026-12-02T08:00:00.000Z", ref_table: "cl_visits" },
      { id: "3", type: "repayment", amount: 200, created_at: "2026-12-02T08:00:00.001Z", ref_table: "cl_bill_voids", note: "Billed twice" },
      { id: "4", type: "debt", amount: 200, created_at: "2026-12-05T08:00:00Z", ref_table: "cl_visits" },
      { id: "5", type: "repayment", amount: 30, created_at: "2026-12-06T08:00:00Z", ref_table: "payments" },
    ]);
    expect(r.balance).toBe(220);
    expect(r.lines.filter((l) => l.billBefore).map((l) => l.id)).toEqual(["2"]);
    expect(r.lines.filter((l) => l.billUndone).map((l) => [l.id, l.note])).toEqual([["3", "Billed twice"]]);
  });
});
