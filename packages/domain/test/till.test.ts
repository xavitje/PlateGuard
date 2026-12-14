import { describe, expect, it } from 'vitest';
import {
  amountDue,
  billTotals,
  changeFor,
  dateOfDay,
  dayNumber,
  splitEqual,
  revenueFigures,
  tillFigures,
  totalsBySeat,
  vatIn,
} from '../src/index.js';

describe('till', () => {
  it('takes btw out of a price that includes it', () => {
    expect(vatIn(1090, 9)).toBe(90);
    expect(vatIn(1210, 21)).toBe(210);
    expect(vatIn(450, 21)).toBe(78); // 78.10
    expect(vatIn(500, 0)).toBe(0);
  });

  it('totals a bill per btw rate, corrections included', () => {
    const t = billTotals([
      { quantity: 2, unitCents: 1850, vatRate: 9 }, // two mains
      { quantity: 3, unitCents: 450, vatRate: 21 }, // three beers
      { quantity: -1, unitCents: 450, vatRate: 21 }, // one beer taken off
      { quantity: 1, unitCents: 350, vatRate: 9 }, // cola
    ]);
    expect(t.totalCents).toBe(3700 + 900 + 350);
    expect(t.vat).toEqual([
      { rate: 9, grossCents: 4050, vatCents: 334, netCents: 3716 },
      { rate: 21, grossCents: 900, vatCents: 156, netCents: 744 },
    ]);
  });

  it('leaves out a rate whose lines cancel out', () => {
    const t = billTotals([
      { quantity: 1, unitCents: 450, vatRate: 21 },
      { quantity: -1, unitCents: 450, vatRate: 21 },
    ]);
    expect(t).toEqual({ totalCents: 0, vat: [] });
  });

  it('adds up what each seat ordered', () => {
    const bySeat = totalsBySeat([
      { quantity: 1, unitCents: 1850, vatRate: 9, seat: 1 },
      { quantity: 1, unitCents: 2100, vatRate: 9, seat: 2 },
      { quantity: 1, unitCents: 600, vatRate: 9, seat: null },
      { quantity: 2, unitCents: 450, vatRate: 21, seat: 1 },
    ]);
    expect([...bySeat]).toEqual([
      [1, 2750],
      [2, 2100],
      [null, 600],
    ]);
  });

  it('splits in equal parts that add up to the total', () => {
    expect(splitEqual(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(splitEqual(-100, 3)).toEqual([-34, -33, -33]);
    expect(splitEqual(500, 1)).toEqual([500]);
    expect(() => splitEqual(500, 0)).toThrow(RangeError);
  });

  it('works out what is still due and the change', () => {
    expect(amountDue(4950, [2000, 1000])).toBe(1950);
    expect(changeFor(1950, 2000)).toBe(50);
    expect(changeFor(1950, 1950)).toBe(0);
    expect(changeFor(1950, 1000)).toBeNull();
  });
});

describe('tillFigures', () => {
  it('adds up the paid bills of a day: btw per rate, corrections, payments and the cash drawer', () => {
    const f = tillFigures([
      {
        lines: [
          { quantity: 2, unitCents: 450, vatRate: 21 },
          { quantity: 1, unitCents: 750, vatRate: 9 },
          { quantity: -1, unitCents: 450, vatRate: 21 },
        ],
        payments: [
          { method: 'CASH', amountCents: 700, tipCents: 100 },
          { method: 'CARD', amountCents: 500, tipCents: 0 },
        ],
      },
      {
        lines: [{ quantity: 1, unitCents: 350, vatRate: 9 }],
        payments: [{ method: 'CARD', amountCents: 350, tipCents: 50 }],
      },
    ]);
    expect(f.bills).toBe(2);
    expect(f.totalCents).toBe(1550);
    expect(f.vat.map((v) => [v.rate, v.grossCents])).toEqual([
      [9, 1100],
      [21, 450],
    ]);
    expect(f.corrections).toEqual({ count: 1, cents: 450 });
    expect(f.payments).toEqual([
      { method: 'CARD', count: 2, amountCents: 850, tipCents: 50 },
      { method: 'CASH', count: 1, amountCents: 700, tipCents: 100 },
    ]);
    expect(f.tipCents).toBe(150);
    expect(f.expectedCashCents).toBe(800);
  });

  it('is all zero for a day without sales', () => {
    expect(tillFigures([])).toMatchObject({
      bills: 0,
      totalCents: 0,
      vat: [],
      expectedCashCents: 0,
    });
  });
});

describe('calendar days', () => {
  it('counts days like the calendar, leap years included', () => {
    expect(dayNumber('1970-01-01')).toBe(0);
    expect(dayNumber('2026-12-14')).toBe(Date.parse('2026-12-14') / 86_400_000);
    expect(dateOfDay(dayNumber('2024-02-28') + 1)).toBe('2024-02-29');
    expect(dateOfDay(dayNumber('2026-12-31') + 1)).toBe('2027-01-01');
    for (let n = 19_000; n < 21_000; n += 37) expect(dayNumber(dateOfDay(n))).toBe(n);
  });
});

describe('revenueFigures', () => {
  const bill = (
    closedAt: string,
    lines: { name: string; quantity: number; unitCents: number }[],
  ) => ({
    closedAt: new Date(closedAt),
    lines: lines.map((l) => ({ ...l, vatRate: 9 })),
    payments: [],
  });

  it('adds up per Amsterdam day and per product, corrections taken off', () => {
    const r = revenueFigures(
      [
        // 23:30 UTC on 1 July is 01:30 on 2 July in Amsterdam.
        bill('2026-07-01T23:30:00Z', [
          { name: 'Bier', quantity: 2, unitCents: 450 },
          { name: 'Bier', quantity: -1, unitCents: 450 },
        ]),
        bill('2026-07-01T12:00:00Z', [{ name: 'Soep', quantity: 1, unitCents: 750 }]),
        // Paid the day before the range: left out.
        bill('2026-06-30T12:00:00Z', [{ name: 'Soep', quantity: 9, unitCents: 750 }]),
        bill('2026-07-01T13:00:00Z', [
          { name: 'Wijn', quantity: 1, unitCents: 600 },
          { name: 'Wijn', quantity: -1, unitCents: 600 },
        ]),
      ],
      '2026-07-01',
      '2026-07-03',
    );
    expect(r.unit).toBe('day');
    expect(r.totalCents).toBe(1200);
    expect(r.periods).toEqual([
      { period: '2026-07-01', bills: 2, totalCents: 750 },
      { period: '2026-07-02', bills: 1, totalCents: 450 },
      { period: '2026-07-03', bills: 0, totalCents: 0 },
    ]);
    expect(r.products).toEqual([
      { name: 'Soep', quantity: 1, totalCents: 750 },
      { name: 'Bier', quantity: 1, totalCents: 450 },
    ]);
    expect(r).not.toHaveProperty('expectedCashCents');
  });

  it('goes per month over a longer range', () => {
    const r = revenueFigures(
      [bill('2026-02-10T12:00:00Z', [{ name: 'Bier', quantity: 1, unitCents: 450 }])],
      '2026-01-01',
      '2026-12-31',
    );
    expect(r.unit).toBe('month');
    expect(r.periods).toHaveLength(12);
    expect(r.periods[1]).toEqual({ period: '2026-02', bills: 1, totalCents: 450 });
  });
});
