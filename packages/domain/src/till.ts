/**
 * Till arithmetic in whole euro cents. Prices include btw, as on a Dutch menu. Pure, no I/O.
 */

/** Dutch btw: 9 for food and soft drinks, 21 for alcohol, 0 for items without btw. */
export const VAT_RATES = [0, 9, 21] as const;
export type VatRate = (typeof VAT_RATES)[number];

export interface TillLine {
  quantity: number;
  unitCents: number;
  vatRate: number;
  seat?: number | null;
}

export interface VatShare {
  rate: number;
  grossCents: number;
  vatCents: number;
  netCents: number;
}

/** The btw inside a price that includes it, rounded to the cent. */
export function vatIn(grossCents: number, rate: number): number {
  return Math.round((grossCents * rate) / (100 + rate));
}

export function lineCents(line: TillLine): number {
  return line.quantity * line.unitCents;
}

/**
 * Total and btw per rate, as a receipt and the day close show them. Btw is worked out once per
 * rate over the summed amount, so the shares always add up to the total.
 */
export function billTotals(lines: readonly TillLine[]): { totalCents: number; vat: VatShare[] } {
  const byRate = new Map<number, number>();
  for (const l of lines) byRate.set(l.vatRate, (byRate.get(l.vatRate) ?? 0) + lineCents(l));
  const vat = [...byRate]
    .filter(([, gross]) => gross !== 0)
    .sort(([a], [b]) => a - b)
    .map(([rate, grossCents]) => {
      const vatCents = vatIn(grossCents, rate);
      return { rate, grossCents, vatCents, netCents: grossCents - vatCents };
    });
  return { totalCents: vat.reduce((s, v) => s + v.grossCents, 0), vat };
}

/** What each seat ordered; lines without a seat are shared by the table (key null). */
export function totalsBySeat(lines: readonly TillLine[]): Map<number | null, number> {
  const out = new Map<number | null, number>();
  for (const l of lines) out.set(l.seat ?? null, (out.get(l.seat ?? null) ?? 0) + lineCents(l));
  return out;
}

/** Splits an amount in equal parts; the first parts take the leftover cents. */
export function splitEqual(totalCents: number, parts: number): number[] {
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError('parts must be 1 or more');
  const base = Math.trunc(totalCents / parts);
  const rest = totalCents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < Math.abs(rest) ? Math.sign(rest) : 0));
}

/** Still to pay: the total minus what was paid (tips do not count against the bill). */
export function amountDue(totalCents: number, paidCents: readonly number[]): number {
  return totalCents - paidCents.reduce((s, p) => s + p, 0);
}

/** Change for cash handed over; null when it is not enough. */
export function changeFor(dueCents: number, tenderedCents: number): number | null {
  return tenderedCents >= dueCents ? tenderedCents - dueCents : null;
}

export interface ReportBill {
  lines: readonly TillLine[];
  payments: readonly { method: string; amountCents: number; tipCents: number }[];
}

/** The day's figures from the bills paid in it, as the Z-report shows them. */
export interface TillFigures {
  bills: number;
  totalCents: number;
  vat: VatShare[];
  /** Lines taken off (negative quantity), and what they were worth. */
  corrections: { count: number; cents: number };
  payments: { method: string; count: number; amountCents: number; tipCents: number }[];
  tipCents: number;
  /** What should be in the drawer from these bills: cash paid plus cash tips. */
  expectedCashCents: number;
}

export function tillFigures(bills: readonly ReportBill[]): TillFigures {
  const lines = bills.flatMap((b) => b.lines);
  const taken = lines.filter((l) => l.quantity < 0);
  const byMethod = new Map<string, TillFigures['payments'][number]>();
  for (const p of bills.flatMap((b) => b.payments)) {
    const m = byMethod.get(p.method) ?? { method: p.method, count: 0, amountCents: 0, tipCents: 0 };
    m.count++;
    m.amountCents += p.amountCents;
    m.tipCents += p.tipCents;
    byMethod.set(p.method, m);
  }
  const payments = [...byMethod.values()].sort((a, b) => a.method.localeCompare(b.method));
  const cash = byMethod.get('CASH');
  return {
    bills: bills.length,
    ...billTotals(lines),
    corrections: { count: taken.length, cents: -taken.reduce((s, l) => s + lineCents(l), 0) },
    payments,
    tipCents: payments.reduce((s, p) => s + p.tipCents, 0),
    expectedCashCents: cash ? cash.amountCents + cash.tipCents : 0,
  };
}
