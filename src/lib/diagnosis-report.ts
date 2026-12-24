/** The diagnoses of a month, counted by age and sex, as the health office asks for them. */
import { AGE_GROUPS, ageGroup, type AgeGroup } from "@/lib/patients-seen";
import { bare, keyOf } from "@/lib/phrases";
import type { XlsxCell } from "@/lib/xlsx";

export type DiagnosedVisit = { diagnosis: string | null; visitDate: string; sex: "female" | "male" | null; birthDate: string | null };
type BySex = { female: number; male: number; unknown: number };
export type DiagnosisRow = BySex & { name: string; total: number; groups: Map<AgeGroup, BySex> };
export type DiagnosisReport = {
  rows: DiagnosisRow[];
  /** Visits with a diagnosis, and those without one. */
  written: number;
  missing: number;
};

/** A full stop or comma at the end does not make another diagnosis; a question mark does: suspected is not confirmed. */
const plain = (line: string) => keyOf(line).replace(/^[\s.,;:]+|[\s.,;:]+$/g, "");

/** Every line of a diagnosis counts once per visit. The spelling used most is shown; different words stay different lines. */
export function countDiagnoses(visits: readonly DiagnosedVisit[]): DiagnosisReport {
  const found = new Map<string, DiagnosisRow & { spellings: Map<string, number> }>();
  let written = 0;
  for (const v of visits) {
    const lines = new Map<string, string>();
    for (const raw of (v.diagnosis ?? "").split(/\r?\n/)) {
      const line = bare(raw);
      const key = plain(line);
      if (key !== "" && !lines.has(key)) lines.set(key, line);
    }
    if (lines.size === 0) continue;
    written++;
    const sex = v.sex ?? "unknown";
    const group = ageGroup(v.birthDate, v.visitDate);
    for (const [key, line] of lines) {
      let row = found.get(key);
      if (!row) found.set(key, (row = { name: line, female: 0, male: 0, unknown: 0, total: 0, groups: new Map(), spellings: new Map() }));
      row[sex]++;
      row.total++;
      const cell = row.groups.get(group) ?? { female: 0, male: 0, unknown: 0 };
      cell[sex]++;
      row.groups.set(group, cell);
      row.spellings.set(line, (row.spellings.get(line) ?? 0) + 1);
    }
  }
  const rows = [...found.values()].map(({ spellings, ...row }): DiagnosisRow => ({ ...row, name: [...spellings].sort((a, b) => b[1] - a[1])[0][0] }));
  return { rows: rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)), written, missing: visits.length - written };
}

/** How many letters to change, add or leave out to get from one word to the other; stops counting past `max`. */
function letters(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    if (Math.min(...next) > max) return max + 1;
    row = next;
  }
  return row[b.length];
}

export type Lookalike = { common: string; rare: string; rareTotal: number };

/**
 * Names that are probably one diagnosis spelled in two ways: one letter apart, two in a long name. Only pointed out, never
 * counted together, and never when a number differs (type 1 and type 2) or one of them is a question.
 */
export function lookalikes(rows: readonly Pick<DiagnosisRow, "name" | "total">[], max = 10): Lookalike[] {
  const digits = (s: string) => s.replace(/\D+/g, " ").trim();
  const out: Lookalike[] = [];
  rows.forEach((r, i) => {
    const b = plain(r.name);
    if (b.length < 5 || b.includes("?")) return;
    const common = rows.slice(0, i).find((c) => {
      const a = plain(c.name);
      const allowed = Math.min(a.length, b.length) >= 9 ? 2 : 1;
      return a.length >= 5 && !a.includes("?") && digits(a) === digits(b) && letters(a, b, allowed) <= allowed;
    });
    if (common) out.push({ common: common.name, rare: r.name, rareTotal: r.total });
  });
  return out.slice(0, max);
}

export type DiagnosisLabels = { diagnosis: string; female: string; male: string; unknown: string; total: string; group: (g: AgeGroup) => string };

/** One line per diagnosis with a column for every age group and sex; "not recorded" columns only when something is in them. */
export function diagnosisSheet(report: DiagnosisReport, l: DiagnosisLabels): XlsxCell[][] {
  const groups: AgeGroup[] = [...AGE_GROUPS.map((g) => g.key), "unknown"];
  const columns = groups
    .flatMap((group) => (["female", "male", "unknown"] as const).map((sex) => ({ group, sex })))
    .filter(({ group, sex }) => (group !== "unknown" && sex !== "unknown") || report.rows.some((r) => (r.groups.get(group)?.[sex] ?? 0) > 0));
  return [
    [l.diagnosis, ...columns.map((c) => `${l.group(c.group)}, ${l[c.sex]}`), l.total],
    ...report.rows.map((r) => [r.name, ...columns.map((c) => r.groups.get(c.group)?.[c.sex] ?? 0), r.total]),
  ];
}
