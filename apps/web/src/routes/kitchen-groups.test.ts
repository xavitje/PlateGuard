import type { KitchenTicketResponse } from '@plateguard/contracts';
import { describe, expect, it } from 'vitest';
import { groupTickets } from './kitchen-groups';

let n = 0;
const tk = (p: Partial<KitchenTicketResponse>): KitchenTicketResponse => ({
  plateId: `p${n++}`,
  table: '12',
  seat: 3,
  course: 2,
  dishName: 'Steak',
  orderedAt: '2026-12-07T19:00:00Z',
  status: 'IN_KITCHEN',
  outcome: 'ADAPTABLE',
  block: null,
  allergies: [],
  checklist: [],
  qrToken: 'x',
  waiterNote: null,
  overridable: false,
  override: null,
  ...p,
});

describe('groupTickets', () => {
  it('merges identical plates for one seat into one line, oldest first', () => {
    const steaks = [1, 2, 3, 4, 5].map((m) => tk({ orderedAt: `2026-12-07T19:0${m}:00Z` }));
    const g = groupTickets([...steaks].reverse())[0]!;
    expect(g.lines).toHaveLength(1);
    expect(g.lines[0]!.plates.map((p) => p.plateId)).toEqual(steaks.map((p) => p.plateId));
    expect(g.orderedAt).toBe('2026-12-07T19:01:00Z');
  });

  it('keeps plates apart when the checks differ, and groups by table and course', () => {
    const plain = tk({ seat: 3 });
    const noSauce = tk({
      seat: 3,
      checklist: [{ id: 'omit:sauce', kind: 'OMIT', componentName: 'Sauce' } as never],
    });
    const dessert = tk({ course: 3, orderedAt: '2026-12-07T18:50:00Z' });
    const other = tk({ table: '4', orderedAt: '2026-12-07T19:30:00Z' });
    const groups = groupTickets([other, plain, noSauce, dessert]);
    expect(groups.map((g) => [g.table, g.course])).toEqual([
      ['12', 3],
      ['12', 2],
      ['4', 2],
    ]);
    expect(groups[1]!.lines).toHaveLength(2);
  });
});
