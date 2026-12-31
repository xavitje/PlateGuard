import type { TableSummary } from '@plateguard/contracts';
import { describe, expect, it } from 'vitest';
import { seatSpots, tableScale } from './table-plan';

const table = (x: number, y: number, over: Partial<TableSummary> = {}): TableSummary => ({
  id: `${x}-${y}`,
  label: '1',
  seats: 4,
  shape: 'SQUARE',
  guests: 0,
  allergyGuests: 0,
  openAlerts: 0,
  position: { x, y },
  size: { w: 10, h: 10 },
  rotation: 0,
  ...over,
});

describe('the drawn floor', () => {
  it('gives every seat its own spot', () => {
    for (const shape of ['ROUND', 'SQUARE', 'RECT'] as const)
      for (let n = 1; n <= 12; n++) {
        const spots = seatSpots(n, shape);
        expect(new Set(spots.map((s) => s.map(Math.round).join())).size).toBe(n);
      }
  });

  it('grows tables until they almost touch, and never shrinks them', () => {
    expect(tableScale([table(30, 50), table(50, 50)], 0.74)).toBeCloseTo(1.84);
    expect(tableScale([table(30, 50), table(31, 50)], 0.74)).toBe(1);
    expect(tableScale([table(50, 50)], 0.74)).toBe(2.4);
  });
});
