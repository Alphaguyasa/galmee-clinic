import { describe, expect, it } from "vitest";
import { monthBook, type BookLabels, type BookPayment } from "./month-book";

const words = "days services payments day dayEth visits billed credit fromVisits repaid takenIn service kind count total time method amount reference forWhat by".split(" ");
const labels = { ...Object.fromEntries(words.map((w) => [w, w])), methodName: (m: string) => m, kindName: (k: string) => k, ethDay: (d: string) => `E ${d}` } as BookLabels;
const pay = (day: string, amount: number, method: string, atVisit = true): BookPayment => ({ day, clock: "09:00", amount, method, reference: null, atVisit, by: "Hana" });
const report = { days: [{ day: "2026-12-10", visits: 2, billed: 500, paid: 300.1, credit: 199.9 }], services: [{ serviceName: "Consultation", kind: "consultation", count: 2, total: 500 }] };

describe("monthBook", () => {
  const [days, services, payments] = monthBook(report as never, [pay("2026-12-12", 50, "telebirr", false), pay("2026-12-10", 100.1, "cash"), pay("2026-12-10", 200, "telebirr")], labels);

  it("puts bills and money side by side, also on a day with only an old balance", () => {
    expect(days.rows).toEqual([
      ["day", "dayEth", "visits", "billed", "credit", "fromVisits", "repaid", "takenIn", "cash", "telebirr"],
      ["2026-12-10", "E 2026-12-10", 2, 500, 199.9, 300.1, 0, 300.1, 100.1, 200],
      ["2026-12-12", "E 2026-12-12", 0, 0, 0, 0, 50, 50, 0, 50],
      ["total", null, 2, 500, 199.9, 300.1, 50, 350.1, 100.1, 250],
    ]);
  });

  it("lists services and every payment", () => {
    expect(services.rows[1]).toEqual(["Consultation", "consultation", 2, 500]);
    expect(payments.rows).toHaveLength(4);
    expect(payments.rows[1]).toEqual(["2026-12-12", "E 2026-12-12", "09:00", 50, "telebirr", null, "repaid", "Hana"]);
  });
});
