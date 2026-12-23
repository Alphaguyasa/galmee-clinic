/** What each doctor's visits brought in over a period, and a share of it for clinics that pay doctors by percentage. */
export const SERVICE_KINDS = ["consultation", "lab", "procedure", "other"] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];
export type DoctorVisit = { doctorId: string | null; paidTotal: number; debtPosted: number; lines: { kind: string; lineTotal: number; reversed: boolean }[] };
export type DoctorRow = { doctorId: string | null; visits: number; billed: number; paid: number; credit: number; kinds: Record<ServiceKind, number> };

const cents = (n: number) => Math.round(n * 100);
const isKind = (k: string): k is ServiceKind => (SERVICE_KINDS as readonly string[]).includes(k);

/** One row per doctor, most billed first; visits without a doctor come last. The rows add up to the income of the period. */
export function incomeByDoctor(visits: readonly DoctorVisit[]): DoctorRow[] {
  const by = new Map<string | null, { visits: number; paid: number; credit: number; kinds: Record<ServiceKind, number> }>();
  for (const v of visits) {
    const row = by.get(v.doctorId) ?? { visits: 0, paid: 0, credit: 0, kinds: { consultation: 0, lab: 0, procedure: 0, other: 0 } };
    row.visits += 1;
    row.paid += cents(v.paidTotal);
    row.credit += cents(v.debtPosted);
    for (const l of v.lines) if (!l.reversed) row.kinds[isKind(l.kind) ? l.kind : "other"] += cents(l.lineTotal);
    by.set(v.doctorId, row);
  }
  return [...by]
    .map(([doctorId, r]) => ({
      doctorId,
      visits: r.visits,
      billed: SERVICE_KINDS.reduce((s, k) => s + r.kinds[k], 0) / 100,
      paid: r.paid / 100,
      credit: r.credit / 100,
      kinds: { consultation: r.kinds.consultation / 100, lab: r.kinds.lab / 100, procedure: r.kinds.procedure / 100, other: r.kinds.other / 100 },
    }))
    .sort((a, b) => Number(a.doctorId === null) - Number(b.doctorId === null) || b.billed - a.billed);
}

/** `percent` of what was billed for the chosen kinds, to the cent. Null when the percentage is not one. */
export function shareOf(row: Pick<DoctorRow, "kinds">, kinds: readonly ServiceKind[], percent: string): number | null {
  const text = percent.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text) || Number(text) > 100) return null;
  const base = kinds.reduce((s, k) => s + cents(row.kinds[k]), 0);
  return Math.round((base * Math.round(Number(text) * 100)) / 10_000) / 100;
}
