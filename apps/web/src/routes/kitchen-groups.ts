import type { KitchenTicketResponse } from '@plateguard/contracts';

/** Identical plates for one seat (same dish, same checks, same state): one line, "5×". */
export interface TicketLine {
  plates: [KitchenTicketResponse, ...KitchenTicketResponse[]];
}

/** The plates of one table and course: they go out together. */
export interface TicketGroup {
  table: string;
  course: number;
  /** The oldest plate's order time: the group's place in the line. */
  orderedAt: string;
  lines: TicketLine[];
}

const sameKey = (t: KitchenTicketResponse) =>
  JSON.stringify([
    t.seat,
    t.dishName,
    t.status,
    t.block,
    t.waiterNote,
    t.override?.reason ?? null,
    t.checklist.map((i) => i.id),
  ]);

/** Groups tickets by table and course, oldest group first; identical plates become one line. */
export function groupTickets(tickets: KitchenTicketResponse[]): TicketGroup[] {
  const groups = new Map<string, TicketGroup & { byKey: Map<string, TicketLine> }>();
  const sorted = [...tickets].sort(
    (a, b) => a.orderedAt.localeCompare(b.orderedAt) || a.seat - b.seat,
  );
  for (const t of sorted) {
    const gk = `${t.table}\u0000${t.course}`;
    let g = groups.get(gk);
    if (!g) {
      g = { table: t.table, course: t.course, orderedAt: t.orderedAt, lines: [], byKey: new Map() };
      groups.set(gk, g);
    }
    const k = sameKey(t);
    const line = g.byKey.get(k);
    if (line) line.plates.push(t);
    else {
      const l: TicketLine = { plates: [t] };
      g.byKey.set(k, l);
      g.lines.push(l);
    }
  }
  return [...groups.values()].map(({ byKey: _, ...g }) => g);
}
