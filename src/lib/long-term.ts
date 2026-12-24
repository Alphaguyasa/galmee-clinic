/** Patients with a long-term illness who have not been seen for a while. No screen here. */
export type LongTermPatient = { patientId: string; cardNo: number; fullName: string; phone: string | null; conditions: string[]; /** Day of the last visit; null when there was none. */ lastVisit: string | null; /** The next appointment, when there is one. */ booked: string | null };

export const NOT_SEEN_DAYS = [30, 60, 90, 180] as const;

/** One line per patient with every illness named once; `rows` are the illnesses that stand now. */
export function byPatient(rows: readonly { patientId: string; label: string }[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const have = out.get(r.patientId) ?? [];
    if (!have.some((x) => x.toLocaleLowerCase() === r.label.toLocaleLowerCase())) out.set(r.patientId, [...have, r.label]);
  }
  return out;
}

/** Who was last here `days` days ago or more and has no appointment, longest first; those never seen come first. */
export function notSeen(patients: readonly LongTermPatient[], today: string, days: number): LongTermPatient[] {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
  return patients
    .filter((p) => p.booked === null && (p.lastVisit === null || p.lastVisit <= limit))
    .sort((a, b) => (a.lastVisit ?? "").localeCompare(b.lastVisit ?? "") || a.fullName.localeCompare(b.fullName));
}
