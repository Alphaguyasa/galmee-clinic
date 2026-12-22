/** The most lines on one prescription; more would run onto a second sheet that can get lost. */
export const RX_MAX_LINES = 12;

/**
 * The medicines on a prescription: one per line of what the doctor wrote, without the numbers or dashes
 * they may have typed in front (the paper numbers them itself).
 */
export function prescriptionLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:\d{1,2}[.)]\s+|[-•*]\s+)?/, "").trim())
    .filter(Boolean);
}
