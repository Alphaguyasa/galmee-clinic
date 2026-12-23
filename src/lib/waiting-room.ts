import type { VisitStatus } from "@/lib/visit-status";

export const NEXT_SHOWN = 4;

/** What the screen in the waiting room says: numbers only, never a name. */
export function waitingRoom(rows: readonly { queueNo: number; status: VisitStatus }[], serving: number): { serving: number; next: number[]; waiting: number } {
  const waiting = rows.filter((r) => r.status === "waiting").map((r) => r.queueNo).sort((a, b) => a - b);
  // Who was passed over is called again only with a new number, so older numbers are not promised here.
  const ahead = waiting.filter((n) => n > serving);
  return { serving, next: ahead.slice(0, NEXT_SHOWN), waiting: ahead.length };
}

/** The three languages under each other: the people waiting do not all read the same one. */
export const ROOM_WORDS = {
  now: { am: "አሁን", om: "Amma", en: "Now" },
  next: { am: "ቀጣይ", om: "Itti aanu", en: "Next" },
} as const;
