/** Lines a doctor writes again and again, offered as buttons. Only from that doctor's own earlier notes. */
export const MAX_PHRASES = 12;
const MAX_LENGTH = 120;

export const keyOf = (line: string) => line.toLocaleLowerCase().replace(/\s+/g, " ").trim();
/** Without the number or dash in front, as on the printed prescription. */
export const bare = (line: string) => line.replace(/^\s*(?:\d{1,2}[.)]\s+|[-•*]\s+)?/, "").replace(/\s+/g, " ").trim();

/**
 * The lines found in at least two notes, most used first; `notes` newest first, so a tie goes to the newer one and the
 * newest spelling is offered. A line counts once per note.
 */
export function usualLines(notes: readonly (string | null)[], max = MAX_PHRASES): string[] {
  const found = new Map<string, { line: string; count: number; order: number }>();
  notes.forEach((note, order) => {
    const seen = new Set<string>();
    for (const raw of (note ?? "").split(/\r?\n/)) {
      const line = bare(raw);
      const key = keyOf(line);
      if (line.length < 3 || line.length > MAX_LENGTH || seen.has(key)) continue;
      seen.add(key);
      const f = found.get(key);
      if (f) f.count++;
      else found.set(key, { line, count: 1, order });
    }
  });
  return [...found.values()]
    .filter((f) => f.count > 1)
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .slice(0, max)
    .map((f) => f.line);
}

/** Puts a line under what is there. A line that is already in the text is not added again. */
export function addLine(text: string, line: string): string {
  if (text.split(/\r?\n/).some((l) => keyOf(bare(l)) === keyOf(line))) return text;
  return text.trim() === "" ? line : `${text.replace(/\s+$/, "")}\n${line}`;
}
