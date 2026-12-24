import { describe, expect, it } from "vitest";
import { byPatient, notSeen, type LongTermPatient } from "./long-term";

const p = (over: Partial<LongTermPatient>): LongTermPatient => ({ patientId: "p", cardNo: 1, fullName: "Abel", phone: null, conditions: ["Diabetes"], lastVisit: "2026-10-01", booked: null, ...over });

describe("patients with a long-term illness", () => {
  it("are one line each, every illness once", () => {
    expect([...byPatient([{ patientId: "a", label: "Diabetes" }, { patientId: "b", label: "Asthma" }, { patientId: "a", label: "diabetes" }, { patientId: "a", label: "Hypertension" }])]).toEqual([["a", ["Diabetes", "Hypertension"]], ["b", ["Asthma"]]]);
  });
  it("are listed from the day the time is over, the longest away first", () => {
    const list = [p({ patientId: "today", lastVisit: "2026-12-24" }), p({ patientId: "edge", lastVisit: "2026-11-24" }), p({ patientId: "inside", lastVisit: "2026-11-25" }), p({ patientId: "long", lastVisit: "2026-01-02" }), p({ patientId: "never", lastVisit: null })];
    expect(notSeen(list, "2026-12-24", 30).map((x) => x.patientId)).toEqual(["never", "long", "edge"]);
  });
  it("leaves out who already has an appointment", () => {
    expect(notSeen([p({ booked: "2027-01-02" })], "2026-12-24", 30)).toEqual([]);
  });
});
