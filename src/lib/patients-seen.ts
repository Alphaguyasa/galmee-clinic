import { ageInYears } from "@/lib/age";
import { csvCell } from "@/lib/month-report";

/** Age groups of the outpatient register; `max` is the last whole year in the group. */
export const AGE_GROUPS = [
  { key: "u1", max: 0 },
  { key: "a1", max: 4 },
  { key: "a5", max: 14 },
  { key: "a15", max: 29 },
  { key: "a30", max: 64 },
  { key: "a65", max: Infinity },
] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number]["key"] | "unknown";

export type SeenVisit = {
  patientId: string;
  visitDate: string;
  sex: "female" | "male" | null;
  birthDate: string | null;
  /** The clinic day the patient was registered. */
  registeredOn: string;
};

export type SeenRow = { group: AgeGroup; female: number; male: number; unknown: number; total: number };
export type PatientsSeen = {
  visits: number;
  /** Different people. */
  patients: number;
  /** Of those, people whose card was made in the same period. */
  registered: number;
  /** Visits by age on the day of the visit and by sex; a group nobody belongs to stays, so the table always looks the same. */
  rows: SeenRow[];
};

export function ageGroup(birthDate: string | null, on: string): AgeGroup {
  if (!birthDate) return "unknown";
  const age = ageInYears(birthDate, new Date(`${on}T00:00:00Z`));
  return AGE_GROUPS.find((g) => age <= g.max)?.key ?? "unknown";
}

/** Counts the visits of one period [from, to). */
export function countPatientsSeen(visits: readonly SeenVisit[], from: string, to: string): PatientsSeen {
  const rows = new Map<AgeGroup, SeenRow>(
    [...AGE_GROUPS.map((g) => g.key), "unknown" as const].map((group) => [group, { group, female: 0, male: 0, unknown: 0, total: 0 }]),
  );
  const people = new Set<string>();
  const registered = new Set<string>();
  for (const v of visits) {
    const row = rows.get(ageGroup(v.birthDate, v.visitDate))!;
    row[v.sex ?? "unknown"] += 1;
    row.total += 1;
    people.add(v.patientId);
    if (v.registeredOn >= from && v.registeredOn < to) registered.add(v.patientId);
  }
  return {
    visits: visits.length,
    patients: people.size,
    registered: registered.size,
    // "Not recorded" only when there is something in it.
    rows: [...rows.values()].filter((r) => r.group !== "unknown" || r.total > 0),
  };
}

export type SeenLabels = { visits: string; patients: string; registered: string; age: string; female: string; male: string; unknown: string; total: string; group: (g: AgeGroup) => string };

/** The same numbers as a CSV file (starts with a BOM for Excel). */
export function patientsSeenCsv(r: PatientsSeen, l: SeenLabels): string {
  const line = (cells: (string | number)[]) => cells.map((c) => csvCell(String(c))).join(",");
  return `﻿${[
    line([l.visits, r.visits]),
    line([l.patients, r.patients]),
    line([l.registered, r.registered]),
    "",
    line([l.age, l.female, l.male, l.unknown, l.total]),
    ...r.rows.map((x) => line([l.group(x.group), x.female, x.male, x.unknown, x.total])),
  ].join("\r\n")}\r\n`;
}
