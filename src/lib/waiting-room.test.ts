import { describe, expect, it } from "vitest";
import { waitingRoom } from "./waiting-room";

const row = (queueNo: number, status: "waiting" | "with_doctor" | "done") => ({ queueNo, status });

describe("waitingRoom", () => {
  it("shows the number called last and the next ones in order", () => {
    const rows = [row(9, "waiting"), row(3, "with_doctor"), row(4, "waiting"), row(1, "done"), row(5, "waiting"), row(7, "waiting"), row(8, "waiting"), row(2, "waiting")];
    expect(waitingRoom(rows, 3)).toEqual({ serving: 3, next: [4, 5, 7, 8], waiting: 5 });
  });
  it("is empty in the morning", () => expect(waitingRoom([], 0)).toEqual({ serving: 0, next: [], waiting: 0 }));
});
