import { describe, expect, it } from "vitest";
import { allergyLine, readVitals, vitalLines, type PatientAlert } from "./vitals";

describe("readVitals", () => {
  it("reads what was typed and leaves empty boxes out", () => {
    expect(readVitals({ temperature: "38,2", systolic: "130", diastolic: " 85 ", pulse: "" })).toEqual({ ok: true, values: { temperature: 38.2, systolic: 130, diastolic: 85 } });
  });
  it("stops typing slips and says where", () => {
    expect(readVitals({ temperature: "382" })).toEqual({ ok: false, field: "temperature", error: "number" });
    expect(readVitals({ pulse: "80.5" })).toEqual({ ok: false, field: "pulse", error: "number" });
    expect(readVitals({ weight_kg: "sixty" })).toEqual({ ok: false, field: "weight_kg", error: "number" });
  });
  it("wants both numbers of a blood pressure, the right way round", () => {
    expect(readVitals({ systolic: "120" })).toEqual({ ok: false, field: "diastolic", error: "pressure" });
    expect(readVitals({ systolic: "80", diastolic: "120" })).toEqual({ ok: false, field: "systolic", error: "pressure" });
  });
  it("refuses an empty set", () => {
    expect(readVitals({ pulse: " " })).toEqual({ ok: false, field: null, error: "empty" });
  });
});

describe("vitalLines", () => {
  it("shows the measured values in reading order with units", () => {
    expect(vitalLines({ weight_kg: 61.5, temperature: 38.2, systolic: 130, diastolic: 85, oxygen: 97 })).toEqual([
      { key: "temperature", value: "38.2 °C" },
      { key: "pressure", value: "130/85" },
      { key: "oxygen", value: "97%" },
      { key: "weight_kg", value: "61.5 kg" },
    ]);
  });
});

describe("allergyLine", () => {
  const alert = (kind: PatientAlert["kind"], label: string, detail: string | null = null): PatientAlert => ({ id: label, kind, label, detail, at: "2026-12-22T08:00:00Z" });
  it("names the allergies with the reaction", () => {
    expect(allergyLine([alert("condition", "Asthma"), alert("allergy", "Penicillin", "rash"), alert("allergy", "Sulfa")], "None known")).toBe("Penicillin (rash), Sulfa");
  });
  it("tells none known from never asked", () => {
    expect(allergyLine([alert("none_known", "")], "None known")).toBe("None known");
    expect(allergyLine([alert("condition", "Asthma")], "None known")).toBeNull();
  });
});
