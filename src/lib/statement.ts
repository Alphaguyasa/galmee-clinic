export type StatementRow = { id?: string; type: string; amount: number | string; created_at: string; note?: string | null; ref_table?: string | null };
/** `billUndone`: the line that takes a corrected bill's debt back; `billBefore`: that debt itself. */
export type StatementLineDTO = { id: string; at: string; type: "debt" | "repayment"; amount: number; balanceAfter: number; note: string | null; billUndone: boolean; billBefore: boolean };

/** Turns ledger rows (oldest first) into statement lines with the running balance. */
export function statementLines(rows: readonly StatementRow[]): { lines: StatementLineDTO[]; balance: number } {
  let balance = 0;
  const lines: StatementLineDTO[] = [];
  for (const r of rows) {
    if (r.type !== "debt" && r.type !== "repayment") continue;
    const amount = Number(r.amount);
    balance = Math.round((balance + (r.type === "debt" ? amount : -amount)) * 100) / 100;
    const billUndone = r.ref_table === "cl_bill_voids";
    if (billUndone) {
      // It is written right after the debt it takes back, for the same amount.
      const before = lines.findLast((l) => l.type === "debt" && l.amount === amount && !l.billBefore && Date.parse(l.at) <= Date.parse(r.created_at));
      if (before) before.billBefore = true;
    }
    lines.push({ id: r.id ?? "", at: r.created_at, type: r.type, amount, balanceAfter: balance, note: r.note ?? null, billUndone, billBefore: false });
  }
  return { lines, balance };
}
