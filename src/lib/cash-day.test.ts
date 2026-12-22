import { describe, expect, it } from "vitest";
import { cashDay } from "./cash-day";

const day = cashDay([
  { userId: "a", amount: 200.1, method: "cash", atVisit: true },
  { userId: "a", amount: 900, method: "telebirr", atVisit: true },
  { userId: "b", amount: 100.2, method: "cash", atVisit: false },
  { userId: null, amount: 50, method: "bank", atVisit: true },
]);

describe("cashDay", () => {
  it("separates money for visits from old balances paid back", () => {
    expect(day).toMatchObject({ count: 4, visits: 1150.1, repaid: 100.2, total: 1250.3, cash: 300.3 });
  });
  it("puts cash first and the other methods by amount", () => {
    expect(day.methods.map((m) => [m.key, m.total])).toEqual([["cash", 300.3], ["telebirr", 900], ["bank", 50]]);
  });
  it("says how much cash each person holds, payments without a name included", () => {
    expect(day.people.map((p) => [p.key, p.cash, p.total])).toEqual([["a", 200.1, 1100.1], ["b", 100.2, 100.2], ["", 0, 50]]);
  });
  it("matches its totals", () => {
    for (const list of [day.methods, day.people]) expect(list.reduce((s, l) => s + l.total, 0)).toBeCloseTo(day.total, 2);
  });
});
