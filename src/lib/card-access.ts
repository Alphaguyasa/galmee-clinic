/** Who opened which patient card in a period: one summary per staff member, for the owner's access check. */

export type CardViewRow = { viewer_id: string; patient_id: string; viewed_at: string };
export type PersonRow = { user_id: string; full_name: string; role: string };
export type PatientRow = { id: string; card_no: number; full_name: string };

export type RecentOpening = { patientId: string; cardNo: number | null; fullName: string | null; at: string };

export type StaffAccess = {
  userId: string;
  /** Null when the person is no longer in this clinic's staff list. */
  fullName: string | null;
  role: string | null;
  openings: number;
  patients: number;
  lastAt: string;
  /** The last few different patients this person opened, newest first. */
  recent: RecentOpening[];
};

export const RECENT_PER_PERSON = 5;

/** The start of the 7-day window ending now (rolling, not calendar weeks). */
export function accessWindowStart(now = new Date()): string {
  return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
}

/** Groups card openings by the person who opened them; most openings first, then the most recent. */
export function summarizeCardOpenings(views: readonly CardViewRow[], people: readonly PersonRow[], patients: readonly PatientRow[]): StaffAccess[] {
  const personById = new Map(people.map((p) => [p.user_id, p]));
  const patientById = new Map(patients.map((p) => [p.id, p]));
  const sorted = [...views].sort((a, b) => (a.viewed_at < b.viewed_at ? 1 : a.viewed_at > b.viewed_at ? -1 : 0));
  const byViewer = new Map<string, { openings: number; seen: Set<string>; lastAt: string; recent: RecentOpening[] }>();
  for (const v of sorted) {
    let s = byViewer.get(v.viewer_id);
    if (!s) {
      s = { openings: 0, seen: new Set(), lastAt: v.viewed_at, recent: [] };
      byViewer.set(v.viewer_id, s);
    }
    s.openings += 1;
    if (!s.seen.has(v.patient_id)) {
      s.seen.add(v.patient_id);
      if (s.recent.length < RECENT_PER_PERSON) {
        const p = patientById.get(v.patient_id);
        s.recent.push({ patientId: v.patient_id, cardNo: p?.card_no ?? null, fullName: p?.full_name ?? null, at: v.viewed_at });
      }
    }
  }
  return [...byViewer.entries()]
    .map(([userId, s]) => {
      const person = personById.get(userId);
      return {
        userId,
        fullName: person?.full_name ?? null,
        role: person?.role ?? null,
        openings: s.openings,
        patients: s.seen.size,
        lastAt: s.lastAt,
        recent: s.recent,
      };
    })
    .sort((a, b) => b.openings - a.openings || (a.lastAt < b.lastAt ? 1 : a.lastAt > b.lastAt ? -1 : 0));
}

export type CardOpening = { userId: string; fullName: string | null; at: string };

/** One patient's card openings with the opener's name, newest first. */
export function nameOpenings(views: readonly { viewer_id: string; viewed_at: string }[], people: readonly PersonRow[]): CardOpening[] {
  const names = new Map(people.map((p) => [p.user_id, p.full_name]));
  return [...views]
    .sort((a, b) => (a.viewed_at < b.viewed_at ? 1 : a.viewed_at > b.viewed_at ? -1 : 0))
    .map((v) => ({ userId: v.viewer_id, fullName: names.get(v.viewer_id) ?? null, at: v.viewed_at }));
}
