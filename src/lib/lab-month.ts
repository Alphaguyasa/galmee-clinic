/** The laboratory's month: how many of each test, and what the results in words were (seen or not seen, positive or negative). */
import { keyOf } from "@/lib/phrases";
import type { XlsxCell } from "@/lib/xlsx";

export type MonthOrder = { testName: string; status: "requested" | "completed" | "cancelled"; results: { analyte: string; value: string; flag: string | null }[] };
export type LabMonthRow = {
  name: string;
  done: number;
  waiting: number;
  /** Finished tests with at least one result marked low, high or abnormal. */
  flagged: number;
  /** Results in words, counted; numbers are left out because every one is different. */
  words: { analyte: string; values: { value: string; count: number }[] }[];
};

const isNumber = (value: string) => /^[<>≤≥~]?\s*\d/.test(value.trim());

function tally<T extends { count: number }>(map: Map<string, T>, key: string, fresh: () => T): T {
  let item = map.get(key);
  if (!item) map.set(key, (item = fresh()));
  item.count++;
  return item;
}

/** Cancelled orders are left out. Tests, results and values that differ only in capitals or spaces count as one. */
export function labMonth(orders: readonly MonthOrder[]): LabMonthRow[] {
  type Analyte = { count: number; name: string; values: Map<string, { count: number; value: string }> };
  const tests = new Map<string, { count: number; row: LabMonthRow; analytes: Map<string, Analyte> }>();
  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const test = tally(tests, keyOf(o.testName), () => ({ count: 0, row: { name: o.testName.trim(), done: 0, waiting: 0, flagged: 0, words: [] }, analytes: new Map() }));
    if (o.status === "requested") {
      test.row.waiting++;
      continue;
    }
    test.row.done++;
    if (o.results.some((r) => r.flag !== null && r.flag !== "normal")) test.row.flagged++;
    for (const r of o.results) {
      if (isNumber(r.value)) continue;
      const analyte = tally(test.analytes, keyOf(r.analyte), () => ({ count: 0, name: r.analyte.trim(), values: new Map() }));
      tally(analyte.values, keyOf(r.value), () => ({ count: 0, value: r.value.trim() }));
    }
  }
  return [...tests.values()]
    .sort((a, b) => b.count - a.count || a.row.name.localeCompare(b.row.name))
    .map(({ row, analytes }) => ({
      ...row,
      words: [...analytes.values()].map((a) => ({ analyte: a.name, values: [...a.values.values()].sort((x, y) => y.count - x.count || x.value.localeCompare(y.value)).map(({ value, count }) => ({ value, count })) })),
    }));
}

export type LabMonthLabels = { test: string; done: string; waiting: string; flagged: string; result: string; value: string; count: string };

/** Two blocks under each other: the tests, then the results in words. */
export function labMonthSheet(rows: readonly LabMonthRow[], l: LabMonthLabels): XlsxCell[][] {
  const words = rows.flatMap((r) => r.words.flatMap((w) => w.values.map((v): XlsxCell[] => [r.name, w.analyte, v.value, v.count])));
  return [[l.test, l.done, l.waiting, l.flagged], ...rows.map((r): XlsxCell[] => [r.name, r.done, r.waiting, r.flagged]), ...(words.length ? [[], [l.test, l.result, l.value, l.count], ...words] : [])];
}
