import { describe, expect, it } from 'vitest';
import { amountDue, billTotals, changeFor, splitEqual, totalsBySeat, vatIn } from '../src/index.js';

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
