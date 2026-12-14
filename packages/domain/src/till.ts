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

export interface RevenueBill extends ReportBill {
  lines: readonly (TillLine & { name: string })[];
  closedAt: Date;
}

/** Turnover over days, weeks or a year: the day close figures plus totals per period and product. */
export interface RevenueFigures extends Omit<TillFigures, 'expectedCashCents'> {
  /** A range over two months is shown per month, otherwise per day. */
  unit: 'day' | 'month';
  /** Every day (yyyy-mm-dd) or month (yyyy-mm) of the range, also those without sales. */
  periods: { period: string; bills: number; totalCents: number }[];
  /** What sold, by name, most turnover first. Corrections are taken off. */
  products: { name: string; quantity: number; totalCents: number }[];
}

/** Days since 1970-01-01 of a yyyy-mm-dd date (proleptic Gregorian), without the Date clock. */
export function dayNumber(date: string): number {
  const [y0, m, d] = date.split('-').map(Number) as [number, number, number];
  const y = m <= 2 ? y0 - 1 : y0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146_097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719_468;
}

/** The yyyy-mm-dd date of a day number; the inverse of dayNumber. */
export function dateOfDay(n: number): string {
  const z = n + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const amsterdamDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' });

/** Revenue of bills paid from..to (yyyy-mm-dd, both included, Amsterdam days). */
export function revenueFigures(
  bills: readonly RevenueBill[],
  from: string,
  to: string,
): RevenueFigures {
  const start = dayNumber(from);
  const end = dayNumber(to);
  const unit = end - start > 62 ? 'month' : 'day';
  const key = (date: string) => (unit === 'month' ? date.slice(0, 7) : date);
  const periods = new Map<string, RevenueFigures['periods'][number]>();
  for (let n = start; n <= end; n++) {
    const k = key(dateOfDay(n));
    if (!periods.has(k)) periods.set(k, { period: k, bills: 0, totalCents: 0 });
  }
  // Bills paid outside the range are left out.
  const inRange = bills.filter((b) => periods.has(key(amsterdamDate.format(b.closedAt))));
  const { expectedCashCents: _, ...f } = tillFigures(inRange);
  const products = new Map<string, RevenueFigures['products'][number]>();
  for (const b of inRange) {
    const p = periods.get(key(amsterdamDate.format(b.closedAt)))!;
    p.bills++;
    p.totalCents += b.lines.reduce((s, l) => s + lineCents(l), 0);
    for (const l of b.lines) {
      const pr = products.get(l.name) ?? { name: l.name, quantity: 0, totalCents: 0 };
      pr.quantity += l.quantity;
      pr.totalCents += lineCents(l);
      products.set(l.name, pr);
    }
  }
  return {
    ...f,
    unit,
    periods: [...periods.values()],
    products: [...products.values()]
      .filter((p) => p.quantity !== 0 || p.totalCents !== 0)
      .sort((a, b) => b.totalCents - a.totalCents || a.name.localeCompare(b.name)),
  };
}
