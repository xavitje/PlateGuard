import type { TableSummary } from '@plateguard/contracts';
import { drawnSize } from '../admin/FloorPlanCanvas';

/** A plate every this many percent along a side; more seats than fit are not drawn. */
const MAX_SPOTS = 12;

/** Where the plates lie on a table, in percent of its size: around a round one, else per side. */
export function seatSpots(seats: number, shape: TableSummary['shape']): [number, number][] {
  const n = Math.min(seats, MAX_SPOTS);
  if (shape === 'ROUND')
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2;
      return [50 + 36 * Math.cos(a), 50 + 36 * Math.sin(a)];
    });
  if (n <= 2)
    return (
      [
        [50, 14],
        [50, 86],
      ] as [number, number][]
    ).slice(0, n);
  const row = (k: number, y: number) =>
    Array.from({ length: k }, (_, i): [number, number] => [((i + 1) / (k + 1)) * 100, y]);
  const top = Math.ceil((n - 2) / 2);
  return [...row(top, 14), [88, 50], ...row(n - 2 - top, 86), [12, 50]];
}

/**
 * How much bigger every table can be drawn than in admin before two of them touch or one leaves
 * the drawing, so a waiter gets the biggest targets. `ratio` is the height of the area in widths.
 */
export function tableScale(tables: TableSummary[], ratio: number): number {
  const boxes = tables.map((t) => {
    const { w, h } = drawnSize(t);
    const turned = t.rotation % 180;
    const long = Math.max(w, h);
    const [bw, bh] = turned === 0 ? [w, h] : turned === 90 ? [h, w] : [long * 1.2, long * 1.2];
    return { x: t.position!.x, y: t.position!.y * ratio, w: bw, h: bh };
  });
  let max = 2.4;
  boxes.forEach((a, i) => {
    // The margin around the area is 9% of the drawing, so 11% of the area's own width.
    max = Math.min(
      max,
      (2 * (Math.min(a.x, 100 - a.x) + 10)) / a.w,
      (2 * (Math.min(a.y, 100 * ratio - a.y) + 10)) / a.h,
    );
    for (const b of boxes.slice(i + 1))
      max = Math.min(
        max,
        0.92 *
          Math.max(
            (2 * Math.abs(a.x - b.x)) / (a.w + b.w),
            (2 * Math.abs(a.y - b.y)) / (a.h + b.h),
          ),
      );
  });
  return Math.max(1, max);
}
