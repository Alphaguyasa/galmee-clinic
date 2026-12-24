import { describe, expect, it } from "vitest";
import { countDiagnoses, diagnosisSheet, type DiagnosedVisit, lookalikes } from "./diagnosis-report";

const visit = (diagnosis: string | null, sex: DiagnosedVisit["sex"] = "female", birthDate: string | null = "1990-01-01"): DiagnosedVisit => ({ diagnosis, sex, birthDate, visitDate: "2026-12-10" });
const labels = { diagnosis: "Diagnosis", female: "F", male: "M", unknown: "?", total: "Total", group: (g: string) => g };

describe("countDiagnoses", () => {
  it("counts each line once per visit, whatever the case, number or full stop", () => {
    const r = countDiagnoses([visit("Malaria\nAnaemia"), visit("1. malaria."), visit("Malaria\nmalaria", "male", "2024-01-01"), visit("  "), visit(null)]);
    expect(r.rows.map((x) => [x.name, x.female, x.male, x.total])).toEqual([["Malaria", 2, 1, 3], ["Anaemia", 1, 0, 1]]);
    expect([r.written, r.missing]).toEqual([3, 2]);
  });

  it("keeps different words and a suspected diagnosis apart", () => {
    expect(countDiagnoses([visit("Typhoid?"), visit("Typhoid"), visit("Typhoid fever")]).rows.map((x) => [x.name, x.total])).toEqual([["Typhoid", 1], ["Typhoid fever", 1], ["Typhoid?", 1]]);
  });

  it("writes one column per age group and sex, unknown only when needed", () => {
    const known = diagnosisSheet(countDiagnoses([visit("Malaria"), visit("Malaria", "male", "2024-01-01")]), labels);
    expect(known[0]).toHaveLength(14);
    expect(known[1]).toEqual(["Malaria", 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 2]);
    const unknown = diagnosisSheet(countDiagnoses([visit("Malaria", null, null)]), labels);
    expect(unknown[0]).toContain("unknown, ?");
    expect(unknown[1].at(-1)).toBe(1);
  });
});

describe("one diagnosis spelled in two ways", () => {
  const rows = (...names: string[]) => names.map((name, i) => ({ name, total: 20 - i }));
  it("is pointed out with the common spelling first", () => {
    expect(lookalikes(rows("Malaria", "Pneumonia", "Malarria", "Pneumonnea", "Typhoid"))).toEqual([
      { common: "Malaria", rare: "Malarria", rareTotal: 18 },
      { common: "Pneumonia", rare: "Pneumonnea", rareTotal: 17 },
    ]);
  });
  it("leaves apart what differs in a number, a question or a short word", () => {
    expect(lookalikes(rows("Diabetes type 2", "Diabetes type 1", "Malaria", "Malaria?", "UTI", "URI", "Gastritis", "Hepatitis"))).toEqual([]);
  });
});
