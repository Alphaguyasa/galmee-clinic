import type { VisitStatus } from "@/lib/visit-status";

type Row = { queueNo: number; status: VisitStatus };

export type QueueBoard<T extends Row> = {
  /** The number called last today; 0 before the first call. */
  serving: number;
  /** The patient behind that number while they are still with the doctor. */
  current: T | null;
  /** Who "Call next" will call: the lowest waiting number after the one called last (the same rule as the database). */
  next: T | null;
  /** Waiting with a number at or below the one called last: "Call next" never reaches them, so they are shown apart. */
  passed: T[];
};

export function queueBoard<T extends Row>(rows: readonly T[], serving: number): QueueBoard<T> {
  const waiting = rows.filter((r) => r.status === "waiting").sort((a, b) => a.queueNo - b.queueNo);
  return {
    serving,
    current: rows.find((r) => r.queueNo === serving && r.status === "with_doctor") ?? null,
    next: waiting.find((r) => r.queueNo > serving) ?? null,
    passed: waiting.filter((r) => r.queueNo <= serving),
  };
}
