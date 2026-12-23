import { describe, expect, it } from "vitest";
import { labMonth, labMonthSheet, type MonthOrder } from "./lab-month";

const film = (value: string, flag: string | null = null): MonthOrder => ({ testName: "Malaria blood film", status: "completed", results: [{ analyte: "Plasmodium", value, flag }] });
const orders: MonthOrder[] = [
  film("Not seen"), film("not  seen", "normal"), film("P. falciparum", "abnormal"),
  { testName: "Haemoglobin", status: "completed", results: [{ analyte: "Hb", value: "10.8", flag: "low" }] },
  { testName: "haemoglobin ", status: "requested", results: [] },
  { testName: "Haemoglobin", status: "cancelled", results: [] },
];

describe("labMonth", () => {
  it("counts tests and the results in words, not the numbers", () => {
    expect(labMonth(orders)).toEqual([
      { name: "Malaria blood film", done: 3, waiting: 0, flagged: 1, words: [{ analyte: "Plasmodium", values: [{ value: "Not seen", count: 2 }, { value: "P. falciparum", count: 1 }] }] },
      { name: "Haemoglobin", done: 1, waiting: 1, flagged: 1, words: [] },
    ]);
  });

  it("writes both blocks, or only the tests when every result is a number", () => {
    const l = { test: "Test", done: "Done", waiting: "Waiting", flagged: "Not normal", result: "Result", value: "Value", count: "Number" };
    expect(labMonthSheet(labMonth(orders), l)).toEqual([["Test", "Done", "Waiting", "Not normal"], ["Malaria blood film", 3, 0, 1], ["Haemoglobin", 1, 1, 1], [], ["Test", "Result", "Value", "Number"], ["Malaria blood film", "Plasmodium", "Not seen", 2], ["Malaria blood film", "Plasmodium", "P. falciparum", 1]]);
    expect(labMonthSheet(labMonth(orders.slice(3)), l)).toHaveLength(2);
  });
});
