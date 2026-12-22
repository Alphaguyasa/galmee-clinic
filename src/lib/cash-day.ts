/** The money taken in on one day, by payment method and by the person who took it. Sums are kept in cents. */
export type CashPayment = { userId: string | null; amount: number; method: string; /** Paid when a visit was billed; otherwise a patient paying back an old balance. */ atVisit: boolean };
export type CashLine = { key: string; visits: number; repaid: number; total: number };
export type PersonLine = CashLine & { cash: number };
export type CashDay = { count: number; visits: number; repaid: number; total: number; cash: number; methods: CashLine[]; people: PersonLine[] };

/** Cash first, because that is what is counted in the drawer; the others by amount. */
export function cashDay(payments: readonly CashPayment[]): CashDay {
  const methods = new Map<string, CashLine>();
  const people = new Map<string, PersonLine>();
  const all = { visits: 0, repaid: 0, total: 0, cash: 0 };
  for (const p of payments) {
    const cents = Math.round(p.amount * 100);
    const part = p.atVisit ? "visits" : "repaid";
    const m = methods.get(p.method) ?? { key: p.method, visits: 0, repaid: 0, total: 0 };
    const who = p.userId ?? "";
    const u = people.get(who) ?? { key: who, visits: 0, repaid: 0, total: 0, cash: 0 };
    for (const row of [m, u, all]) {
      row[part] += cents;
      row.total += cents;
    }
    if (p.method === "cash") {
      u.cash += cents;
      all.cash += cents;
    }
    methods.set(p.method, m);
    people.set(who, u);
  }
  const birr = <T extends CashLine>(l: T): T => ({ ...l, visits: l.visits / 100, repaid: l.repaid / 100, total: l.total / 100 });
  return {
    count: payments.length,
    visits: all.visits / 100,
    repaid: all.repaid / 100,
    total: all.total / 100,
    cash: all.cash / 100,
    methods: [...methods.values()].sort((a, b) => Number(b.key === "cash") - Number(a.key === "cash") || b.total - a.total).map(birr),
    people: [...people.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key)).map((l) => ({ ...birr(l), cash: l.cash / 100 })),
  };
}
