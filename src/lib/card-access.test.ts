import { describe, expect, it } from "vitest";
import { accessWindowStart, nameOpenings, summarizeCardOpenings } from "./card-access";

const view = (viewer: string, patient: string, at: string) => ({ viewer_id: viewer, patient_id: patient, viewed_at: at });

describe("summarizeCardOpenings", () => {
  const people = [
    { user_id: "u1", full_name: "Reception One", role: "staff" },
    { user_id: "u2", full_name: "Doctor Two", role: "staff" },
  ];
  const patients = [
    { id: "p1", card_no: 11, full_name: "Patient A" },
    { id: "p2", card_no: 12, full_name: "Patient B" },
  ];

  it("gives one line per person with openings, different patients and the last time", () => {
    const rows = summarizeCardOpenings(
      [
        view("u2", "p1", "2026-12-10T08:00:00Z"),
        view("u1", "p1", "2026-12-11T08:00:00Z"),
        view("u1", "p1", "2026-12-12T08:00:00Z"),
        view("u1", "p2", "2026-12-12T09:00:00Z"),
      ],
      people,
      patients,
    );
    expect(rows.map((r) => [r.fullName, r.openings, r.patients, r.lastAt])).toEqual([
      ["Reception One", 3, 2, "2026-12-12T09:00:00Z"],
      ["Doctor Two", 1, 1, "2026-12-10T08:00:00Z"],
    ]);
    expect(rows[0].recent.map((o) => [o.cardNo, o.at])).toEqual([
      [12, "2026-12-12T09:00:00Z"],
      [11, "2026-12-12T08:00:00Z"],
    ]);
  });

  it("keeps the five most recent different patients and survives missing names", () => {
    const views = Array.from({ length: 8 }, (_, i) => view("gone", `x${i}`, `2026-12-1${i}T08:00:00Z`));
    const [row] = summarizeCardOpenings(views, people, patients);
    expect(row.fullName).toBeNull();
    expect(row.openings).toBe(8);
    expect(row.recent.map((o) => o.patientId)).toEqual(["x7", "x6", "x5", "x4", "x3"]);
    expect(row.recent[0].fullName).toBeNull();
  });

  it("is empty without openings", () => {
    expect(summarizeCardOpenings([], people, patients)).toEqual([]);
  });
});

describe("accessWindowStart", () => {
  it("is seven days before now", () => {
    expect(accessWindowStart(new Date("2026-12-13T19:00:00Z"))).toBe("2026-12-06T19:00:00.000Z");
  });
});

describe("nameOpenings", () => {
  it("names each opening, newest first, and keeps unknown openers", () => {
    const rows = nameOpenings(
      [
        { viewer_id: "u1", viewed_at: "2026-12-10T08:00:00Z" },
        { viewer_id: "gone", viewed_at: "2026-12-12T08:00:00Z" },
      ],
      [{ user_id: "u1", full_name: "Reception One", role: "staff" }],
    );
    expect(rows).toEqual([
      { userId: "gone", fullName: null, at: "2026-12-12T08:00:00Z" },
      { userId: "u1", fullName: "Reception One", at: "2026-12-10T08:00:00Z" },
    ]);
  });
});
