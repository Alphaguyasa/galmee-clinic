/** Measurements over time, one line per kind, laid out for a small drawing. It shows what was measured and judges nothing. */
import type { VitalField, VitalValues } from "@/lib/vitals";

export type Reading = { at: string; values: VitalValues };
export type TrendKey = "pressure" | "weight_kg" | "temperature" | "pulse" | "oxygen" | "respiration" | "height_cm";
type Line = { points: { x: number; y: number }[] };
export type Trend = {
  key: TrendKey;
  /** Blood pressure has two lines, the upper and the lower value. */
  lines: Line[];
  first: string;
  last: string;
  /** Newest value as read aloud ("120/80", "61.5"). */
  now: string;
  /** Change since the reading before, in the same unit; null for pressure (two numbers). */
  change: number | null;
  low: number;
  high: number;
  count: number;
};

const FIELDS: Record<TrendKey, VitalField[]> = {
  pressure: ["systolic", "diastolic"], weight_kg: ["weight_kg"], temperature: ["temperature"], pulse: ["pulse"], oxygen: ["oxygen"], respiration: ["respiration"], height_cm: ["height_cm"],
};
/** The smallest height of the drawing in the unit of the value, so 61.2 and 61.4 kg do not look like a cliff. */
const SPAN: Record<TrendKey, number> = { pressure: 60, weight_kg: 4, temperature: 3, pulse: 40, oxygen: 10, respiration: 12, height_cm: 10 };
const ORDER: TrendKey[] = ["pressure", "weight_kg", "temperature", "pulse", "oxygen", "respiration", "height_cm"];
export const WIDTH = 300;
export const HEIGHT = 80;
const PAD = 8;

const tidy = (n: number) => Math.round(n * 100) / 100;

/** Places readings (oldest first, at least two moments) on the drawing; every reading has as many values as there are lines. */
function layOut(readings: readonly { at: string; values: number[] }[], minSpan: number): { lines: Line[]; low: number; high: number } {
  const all = readings.flatMap((r) => r.values);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const span = Math.max(high - low, minSpan) || 1;
  const bottom = (low + high) / 2 - span / 2;
  const [from, to] = [Date.parse(readings[0].at), Date.parse(readings.at(-1)!.at)];
  const x = (at: string) => tidy(PAD + ((Date.parse(at) - from) / (to - from)) * (WIDTH - 2 * PAD));
  const y = (v: number) => tidy(HEIGHT - PAD - ((v - bottom) / span) * (HEIGHT - 2 * PAD));
  return { lines: readings[0].values.map((_, i) => ({ points: readings.map((r) => ({ x: x(r.at), y: y(r.values[i]) })) })), low, high };
}

/** The kinds with at least two readings on different moments. `readings` in any order. */
export function vitalTrends(readings: readonly Reading[]): Trend[] {
  const inOrder = [...readings].sort((a, b) => a.at.localeCompare(b.at));
  return ORDER.flatMap((key): Trend[] => {
    const fields = FIELDS[key];
    const own = inOrder.filter((r) => fields.every((f) => r.values[f] !== undefined));
    if (own.length < 2 || own[0].at === own.at(-1)!.at) return [];
    const { lines, low, high } = layOut(own.map((r) => ({ at: r.at, values: fields.map((f) => r.values[f]!) })), SPAN[key]);
    const [last, before] = [own.at(-1)!, own.at(-2)!];
    return [
      {
        key,
        lines,
        first: own[0].at,
        last: last.at,
        now: fields.map((f) => last.values[f]).join("/"),
        change: fields.length === 1 ? tidy(last.values[fields[0]]! - before.values[fields[0]]!) : null,
        low,
        high,
        count: own.length,
      },
    ];
  });
}

export type LabReading = { at: string; analyte: string; value: string; unit: string | null };
export type LabTrend = Omit<Trend, "key"> & { name: string; unit: string };

/**
 * Test items with a number as result at two moments or more, in the same unit; words ("Not seen", ">200") are left out.
 * The item measured last comes first. Values are never converted: another unit is another line.
 */
export function labTrends(readings: readonly LabReading[]): LabTrend[] {
  const groups = new Map<string, { at: string; value: number; name: string; unit: string }[]>();
  for (const r of [...readings].sort((a, b) => a.at.localeCompare(b.at))) {
    const text = r.value.trim().replace(/^(\d{1,3})(,\d{3})+(?=\.|$)/, (m) => m.replace(/,/g, ""));
    if (!/^\d+(\.\d+)?$/.test(text)) continue;
    const [name, unit] = [r.analyte.trim(), (r.unit ?? "").trim()];
    const key = `${name.toLowerCase()}|${unit.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), { at: r.at, value: Number(text), name, unit }]);
  }
  return [...groups.values()]
    .filter((g) => g.length > 1 && g[0].at !== g.at(-1)!.at)
    .map((g) => {
      const [last, before] = [g.at(-1)!, g.at(-2)!];
      // A tenth of the value at least, so ordinary wobble does not look like a cliff.
      const { lines, low, high } = layOut(g.map((r) => ({ at: r.at, values: [r.value] })), last.value / 10);
      return { name: last.name, unit: last.unit, lines, low, high, first: g[0].at, last: last.at, now: String(last.value), change: tidy(last.value - before.value), count: g.length };
    })
    .sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0");
