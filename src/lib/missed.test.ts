import { describe, expect, it } from "vitest";
import { stillMissed, type PastBooking } from "./missed";

const b = (id: string, patientId: string, day: string): PastBooking => ({ id, patientId, doctorId: "d", startsAt: `${day}T06:00:00Z`, note: null });
const dayOf = (iso: string) => iso.slice(0, 10);

describe("who to call after a missed appointment", () => {
  it("has one line per patient, the newest first, and counts how often", () => {
    const list = stillMissed([b("1", "abdi", "2026-12-01"), b("2", "hana", "2026-12-20"), b("3", "abdi", "2026-12-15")], new Map(), new Set(), dayOf);
    expect(list.map((x) => [x.id, x.times])).toEqual([["2", 1], ["3", 2]]);
  });
  it("leaves out who came on the day or later, and who has a new appointment", () => {
    const bookings = [b("1", "came", "2026-12-10"), b("2", "cameLater", "2026-12-10"), b("3", "cameBefore", "2026-12-10"), b("4", "booked", "2026-12-10")];
    const visits = new Map([["came", "2026-12-10"], ["cameLater", "2026-12-12"], ["cameBefore", "2026-12-09"]]);
    expect(stillMissed(bookings, visits, new Set(["booked"]), dayOf).map((x) => x.id)).toEqual(["3"]);
  });
});
