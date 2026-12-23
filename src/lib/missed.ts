/** Patients who had an appointment and did not come, for a friendly call. */
export type PastBooking = { id: string; patientId: string; doctorId: string; startsAt: string; note: string | null };

export const MISSED_DAYS = [7, 30, 90] as const;

/**
 * One line per patient, the newest missed appointment first. Who has been at the clinic on that day or later, or has a
 * new appointment, needs no call. Visits are clinic days ('YYYY-MM-DD'); `dayOf` turns an instant into one.
 */
export function stillMissed(
  bookings: readonly PastBooking[],
  lastVisitDay: ReadonlyMap<string, string>,
  bookedAgain: ReadonlySet<string>,
  dayOf: (iso: string) => string,
): (PastBooking & { times: number })[] {
  const byPatient = new Map<string, PastBooking[]>();
  for (const b of bookings) byPatient.set(b.patientId, [...(byPatient.get(b.patientId) ?? []), b]);
  return [...byPatient.values()]
    .flatMap((list) => {
      const newest = [...list].sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
      const visit = lastVisitDay.get(newest.patientId);
      if (bookedAgain.has(newest.patientId) || (visit !== undefined && visit >= dayOf(newest.startsAt))) return [];
      return [{ ...newest, times: list.length }];
    })
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
}
