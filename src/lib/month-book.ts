/** The month for the accountant: what was billed and what money really came in, day by day, and every payment. */
import type { MonthlyIncome } from "@/lib/month-report";
import type { XlsxCell, XlsxSheet } from "@/lib/xlsx";

export type BookPayment = { day: string; clock: string; amount: number; method: string; reference: string | null; atVisit: boolean; by: string | null };
export type BookLabels = {
  days: string; services: string; payments: string; day: string; dayEth: string; visits: string; billed: string; credit: string; fromVisits: string; repaid: string; takenIn: string;
  service: string; kind: string; count: string; total: string; time: string; method: string; amount: string; reference: string; forWhat: string; by: string;
  methodName: (key: string) => string; kindName: (key: string) => string; ethDay: (day: string) => string;
};

const cents = (n: number) => Math.round(n * 100);

/**
 * A day is in the book when a visit was closed or money came in. Billed and credit come from the closed visits, the money
 * from the payments, so the columns of the methods add up to "taken in".
 */
export function monthBook(report: Pick<MonthlyIncome, "days" | "services">, payments: readonly BookPayment[], l: BookLabels): XlsxSheet[] {
  const methods = [...new Set(payments.map((p) => p.method))].sort((a, b) => Number(b === "cash") - Number(a === "cash") || a.localeCompare(b));
  const visits = new Map(report.days.map((d) => [d.day, d]));
  const days = [...new Set([...visits.keys(), ...payments.map((p) => p.day)])].sort();
  const sum = (list: readonly BookPayment[]) => list.reduce((s, p) => s + cents(p.amount), 0) / 100;
  const money = (list: readonly BookPayment[]) => [sum(list.filter((p) => p.atVisit)), sum(list.filter((p) => !p.atVisit)), sum(list), ...methods.map((m) => sum(list.filter((p) => p.method === m)))];
  const add = (key: "visits" | "billed" | "credit") => report.days.reduce((s, d) => s + cents(d[key]), 0) / 100;

  const dayRows: XlsxCell[][] = days.map((day) => {
    const v = visits.get(day);
    return [day, l.ethDay(day), v?.visits ?? 0, v?.billed ?? 0, v?.credit ?? 0, ...money(payments.filter((p) => p.day === day))];
  });
  return [
    {
      name: l.days,
      rows: [
        [l.day, l.dayEth, l.visits, l.billed, l.credit, l.fromVisits, l.repaid, l.takenIn, ...methods.map(l.methodName)],
        ...dayRows,
        [l.total, null, add("visits"), add("billed"), add("credit"), ...money(payments)],
      ],
    },
    { name: l.services, rows: [[l.service, l.kind, l.count, l.total], ...report.services.map((s): XlsxCell[] => [s.serviceName, l.kindName(s.kind), s.count, s.total])] },
    {
      name: l.payments,
      rows: [
        [l.day, l.dayEth, l.time, l.amount, l.method, l.reference, l.forWhat, l.by],
        ...payments.map((p): XlsxCell[] => [p.day, l.ethDay(p.day), p.clock, p.amount, l.methodName(p.method), p.reference, p.atVisit ? l.fromVisits : l.repaid, p.by]),
      ],
    },
  ];
}
