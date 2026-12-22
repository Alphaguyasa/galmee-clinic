import { describe, expect, it } from "vitest";
import { queueBoard } from "./queue-board";

const row = (queueNo: number, status: "waiting" | "with_doctor" | "lab" | "done") => ({ queueNo, status });

describe("queueBoard", () => {
  it("before the first call: nobody current, the first waiting number is next", () => {
    const b = queueBoard([row(2, "waiting"), row(1, "waiting")], 0);
    expect(b).toEqual({ serving: 0, current: null, next: row(1, "waiting"), passed: [] });
  });
  it("skips numbers that are not waiting", () => {
    const b = queueBoard([row(1, "with_doctor"), row(2, "done"), row(3, "lab"), row(4, "waiting")], 1);
    expect(b.current?.queueNo).toBe(1);
    expect(b.next?.queueNo).toBe(4);
  });
  it("a patient put back to waiting by hand is shown as passed over, not lost", () => {
    const b = queueBoard([row(1, "waiting"), row(2, "with_doctor")], 2);
    expect(b.passed.map((r) => r.queueNo)).toEqual([1]);
    expect(b.next).toBeNull();
  });
  it("nobody current once the called patient went to the lab or was billed", () => {
    expect(queueBoard([row(5, "lab")], 5).current).toBeNull();
    expect(queueBoard([], 5)).toEqual({ serving: 5, current: null, next: null, passed: [] });
  });
});
