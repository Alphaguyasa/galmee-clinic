import { describe, expect, it } from "vitest";
import { ageGroup, countPatientsSeen, patientsSeenCsv, type SeenVisit } from "./patients-seen";

const visit = (over: Partial<SeenVisit> = {}): SeenVisit => ({
  patientId: "a",
  visitDate: "2026-12-10",
  sex: "female",
  birthDate: "1990-01-01",
  registeredOn: "2026-11-01",
  ...over,
});

describe("ageGroup", () => {
  it("uses the age on the day of the visit", () => {
    expect(ageGroup("2025-12-11", "2026-12-10")).toBe("u1");
    expect(ageGroup("2025-12-10", "2026-12-10")).toBe("a1");
    expect(ageGroup("2021-12-10", "2026-12-10")).toBe("a5");
    expect(ageGroup("2011-12-10", "2026-12-10")).toBe("a15");
    expect(ageGroup("1961-12-11", "2026-12-10")).toBe("a30");
    expect(ageGroup("1961-12-10", "2026-12-10")).toBe("a65");
    expect(ageGroup(null, "2026-12-10")).toBe("unknown");
  });
});

describe("countPatientsSeen", () => {
  const r = countPatientsSeen(
    [
      visit(),
      visit({ visitDate: "2026-12-12" }),
      visit({ patientId: "b", sex: "male", birthDate: "2024-01-01", registeredOn: "2026-12-10" }),
      visit({ patientId: "c", sex: null, birthDate: null, registeredOn: "2027-01-09" }),
    ],
    "2026-12-10",
    "2027-01-09",
  );
  it("counts visits, different people, and people registered in the period", () => {
    expect([r.visits, r.patients, r.registered]).toEqual([4, 3, 1]);
  });
  it("every visit is in the table exactly once", () => {
    expect(r.rows.reduce((n, x) => n + x.total, 0)).toBe(4);
    expect(r.rows.find((x) => x.group === "a30")).toMatchObject({ female: 2, total: 2 });
    expect(r.rows.find((x) => x.group === "a1")).toMatchObject({ male: 1 });
    expect(r.rows.find((x) => x.group === "unknown")).toMatchObject({ unknown: 1 });
  });
  it("leaves the not-recorded line out when nothing is missing", () => {
    expect(countPatientsSeen([visit()], "2026-12-10", "2027-01-09").rows).toHaveLength(6);
  });
  it("writes a CSV with the same numbers and keeps an age range as text", () => {
    const l = { visits: "V", patients: "P", registered: "R", age: "Age", female: "F", male: "M", unknown: "?", total: "T", group: (g: string) => g };
    expect(patientsSeenCsv(r, l).split("\r\n").slice(0, 7)).toEqual(["﻿V,4", "P,3", "R,1", "", "Age,F,M,?,T", "u1,0,0,0,0", "a1,0,1,0,1"]);
  });
});
