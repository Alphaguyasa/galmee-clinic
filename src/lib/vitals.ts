/** Vital signs: what can be typed, and how a set reads on one line. The ranges only stop typing slips; they judge nothing. */

export const VITAL_FIELDS = ["temperature", "systolic", "diastolic", "pulse", "respiration", "oxygen", "weight_kg", "height_cm"] as const;
export type VitalField = (typeof VITAL_FIELDS)[number];
export type VitalValues = Partial<Record<VitalField, number>>;

/** The same limits as the database. */
const RANGE: Record<VitalField, { min: number; max: number; decimals: number }> = {
  temperature: { min: 30, max: 45, decimals: 1 },
  systolic: { min: 40, max: 300, decimals: 0 },
  diastolic: { min: 20, max: 200, decimals: 0 },
  pulse: { min: 20, max: 300, decimals: 0 },
  respiration: { min: 4, max: 120, decimals: 0 },
  oxygen: { min: 30, max: 100, decimals: 0 },
  weight_kg: { min: 0.3, max: 400, decimals: 2 },
  height_cm: { min: 20, max: 250, decimals: 1 },
};
export const wholeNumber = (f: VitalField) => RANGE[f].decimals === 0;

export type VitalsCheck = { ok: true; values: VitalValues } | { ok: false; field: VitalField | null; error: "empty" | "number" | "pressure" };

/** Reads the typed boxes; empty ones are left out. Blood pressure needs both numbers, the upper one higher. */
export function readVitals(typed: Partial<Record<VitalField, string>>): VitalsCheck {
  const values: VitalValues = {};
  for (const f of VITAL_FIELDS) {
    const text = (typed[f] ?? "").trim().replace(",", ".");
    if (text === "") continue;
    const { min, max, decimals } = RANGE[f];
    const n = Number(text);
    const places = text.split(".")[1]?.length ?? 0;
    if (!/^\d{1,3}(\.\d+)?$/.test(text) || places > decimals || n < min || n > max) return { ok: false, field: f, error: "number" };
    values[f] = n;
  }
  if ((values.systolic === undefined) !== (values.diastolic === undefined)) return { ok: false, field: values.systolic === undefined ? "systolic" : "diastolic", error: "pressure" };
  if (values.systolic !== undefined && values.diastolic !== undefined && values.systolic <= values.diastolic) return { ok: false, field: "systolic", error: "pressure" };
  return Object.keys(values).length === 0 ? { ok: false, field: null, error: "empty" } : { ok: true, values };
}

export type VitalLine = { key: "temperature" | "pressure" | "pulse" | "respiration" | "oxygen" | "weight_kg" | "height_cm"; value: string };

/** The measured values in reading order, with units; pressure as one value. */
export function vitalLines(v: VitalValues): VitalLine[] {
  const out: VitalLine[] = [];
  const add = (key: VitalLine["key"], n: number | undefined, unit: string) => n !== undefined && out.push({ key, value: `${n}${unit}` });
  add("temperature", v.temperature, " °C");
  if (v.systolic !== undefined && v.diastolic !== undefined) out.push({ key: "pressure", value: `${v.systolic}/${v.diastolic}` });
  add("pulse", v.pulse, "/min");
  add("respiration", v.respiration, "/min");
  add("oxygen", v.oxygen, "%");
  add("weight_kg", v.weight_kg, " kg");
  add("height_cm", v.height_cm, " cm");
  return out;
}

export type AlertKind = "allergy" | "condition" | "none_known";
export type PatientAlert = { id: string; kind: AlertKind; label: string; detail: string | null; at: string };

/** What a paper or a warning says about allergies: the names, that there are none known, or that nobody asked (null). */
export function allergyLine(alerts: readonly PatientAlert[], noneKnown: string): string | null {
  const names = alerts.filter((a) => a.kind === "allergy").map((a) => (a.detail ? `${a.label} (${a.detail})` : a.label));
  if (names.length > 0) return names.join(", ");
  return alerts.some((a) => a.kind === "none_known") ? noneKnown : null;
}
