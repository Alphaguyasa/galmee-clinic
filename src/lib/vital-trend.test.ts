import { describe, expect, it } from "vitest";
import { HEIGHT, labTrends, signed, vitalTrends, WIDTH } from "./vital-trend";

const at = (day: number, values: Parameters<typeof vitalTrends>[0][number]["values"]) => ({ at: `2026-12-${String(day).padStart(2, "0")}T08:00:00Z`, values });

describe("measurements over time", () => {
  it("needs two readings of the same kind, and puts them in time order", () => {
    const t = vitalTrends([at(20, { weight_kg: 61.5, temperature: 37 }), at(10, { weight_kg: 60 }), at(1, { weight_kg: 62, pulse: 80 })]);
    expect(t.map((x) => x.key)).toEqual(["weight_kg"]);
    expect(t[0]).toMatchObject({ now: "61.5", change: 1.5, low: 60, high: 62, count: 3, first: at(1, {}).at, last: at(20, {}).at });
    expect(t[0].lines[0].points.map((p) => p.x)).toEqual([8, 142.53, 292]);
  });
  it("draws blood pressure as two lines and only from full pairs", () => {
    const t = vitalTrends([at(1, { systolic: 150, diastolic: 95 }), at(8, { systolic: 130, diastolic: 85 }), at(9, { systolic: 120 })]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ key: "pressure", now: "130/85", change: null, low: 85, high: 150 });
    const [upper, lower] = t[0].lines;
    expect(upper.points[0].y).toBeLessThan(upper.points[1].y);
    expect(upper.points[1].y).toBeLessThan(lower.points[1].y);
  });
  it("a hair of difference does not fill the drawing, and nothing leaves it", () => {
    const [w] = vitalTrends([at(1, { weight_kg: 61.2 }), at(2, { weight_kg: 61.4 })]);
    const ys = w.lines[0].points.map((p) => p.y);
    expect(Math.abs(ys[0] - ys[1])).toBeLessThan(5);
    const [wild] = vitalTrends([at(1, { pulse: 40 }), at(2, { pulse: 200 }), at(3, { pulse: 90 })]);
    for (const p of wild.lines[0].points) {
      expect(p.x >= 0 && p.x <= WIDTH && p.y >= 0 && p.y <= HEIGHT).toBe(true);
    }
  });
  it("two readings of the same moment are no trend", () => {
    expect(vitalTrends([at(1, { pulse: 80 }), at(1, { pulse: 82 })])).toEqual([]);
  });
  it("says a change with its sign", () => {
    expect([signed(1.5), signed(-2), signed(0)]).toEqual(["+1.5", "−2", "±0"]);
  });
});

describe("lab values over time", () => {
  const lab = (day: number, analyte: string, value: string, unit: string | null = "g/dL") => ({ at: `2026-12-${String(day).padStart(2, "0")}T08:00:00Z`, analyte, value, unit });
  it("puts the same item together however it was typed, newest item first", () => {
    const t = labTrends([lab(9, "Haemoglobin", "10.8"), lab(1, " haemoglobin", "9.5", "g/dl "), lab(2, "Platelets", "150,000", "/uL"), lab(12, "Platelets", "210,000", "/uL")]);
    expect(t.map((x) => [x.name, x.now, x.change, x.low, x.high])).toEqual([["Platelets", "210000", 60000, 150000, 210000], ["Haemoglobin", "10.8", 1.3, 9.5, 10.8]]);
  });
  it("leaves out words, single results and other units", () => {
    expect(labTrends([lab(1, "Plasmodium", "Not seen"), lab(2, "Plasmodium", "Seen"), lab(1, "Glucose", "95", "mg/dL"), lab(5, "Glucose", "5.3", "mmol/L"), lab(3, "ESR", ">100"), lab(4, "ESR", "20")])).toEqual([]);
  });
  it("draws two equal values as a flat line, also at zero", () => {
    const [z] = labTrends([lab(1, "Protein", "0"), lab(4, "Protein", "0")]);
    expect(z.lines[0].points.map((p) => p.y)).toEqual([HEIGHT / 2, HEIGHT / 2]);
  });
});
