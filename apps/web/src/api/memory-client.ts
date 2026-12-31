import type {
  AllergyOptions,
  MenuLayout,
  AlertResponse,
  KitchenTicketResponse,
  OrgLocation,
  BarQueueItem,
  OrgLocationsResponse,
  PaymentInput,
  RevenueResponse,
  TillReportResponse,
  PlateStatusName,
  SeatResponse,
  TableResponse,
} from '@plateguard/contracts';
import {
  assess,
  assessDrink,
  billTotals,
  revenueFigures,
  tillFigures,
  type ReportBill,
  type RevenueBill,
  kitchenBlock,
  kitchenChecklist,
  orderAlerts,
  ROLE_PERMISSIONS,
  type Role,
  uncheckedItems,
  type ResolvedDish,
} from '@plateguard/domain';
import {
  DEMO_DISHES,
  DEMO_DRINKS,
  DEMO_PRICES,
  DEMO_FLOORS,
  DEMO_INGREDIENTS,
  DEMO_PLACEMENT,
  DEMO_SERVICE,
  DEMO_TABLES,
  type DemoSeat,
  type DemoService,
} from '../demo';
import { ApiError, type ServiceClient } from './client';
import { createMemoryAdmin } from './memory-admin';
import { createMemoryIncidents } from './memory-incidents';
import { createMemoryPos } from './memory-pos';
import { createMemoryPrinters } from './memory-printers';
import { createMemorySetup } from './memory-setup';

const LOCATION = 'demo';
const meFor = (role: Role) => ({
  user: { id: 'demo', name: 'Demo Waiter', locale: 'en', avatar: '' },
  locations: [
    {
      id: LOCATION,
      organizationId: 'demo',
      name: 'Demo',
      slug: 'demo',
      permissions: [...ROLE_PERMISSIONS[role]],
    },
  ],
  // A second location of the demo restaurant, to try switching.
  elsewhere: [{ id: 'noord', name: 'Noord', slug: 'demo-noord' }],
});

/**
 * The same contract as the API, held in memory on the demo data. Used by the tests, so they
 * run without a server; it applies the same rules (alerts only from orders).
 */
export function createMemoryClient(
  seed: DemoService = DEMO_SERVICE,
  dishes: ResolvedDish[] = DEMO_DISHES,
  /** Whose permissions the signed-in demo user has. The owner can do everything. */
  role: Role = 'OWNER',
): ServiceClient {
  const ME = meFor(role);
  const state: DemoService = structuredClone(seed);
  let nextId = 1;
  let passCheck = false;
  let allergyOptions: AllergyOptions = { quick: null, own: [] };
  let menuLayout: MenuLayout | null = null;
  let profile = { name: ME.locations[0]!.name, address: '', photo: '' };
  // The demo restaurant is on a paid plan, so adding a location can be tried.
  let others: OrgLocation[] = [];
  const locations = (): OrgLocationsResponse => ({
    plan: 'full',
    organization: profile.name,
    maxLocations: null,
    locations: [{ id: LOCATION, slug: 'demo', ...profile }, ...others],
  });
  const OPEN: PlateStatusName[] = ['ASSESSED', 'IN_KITCHEN', 'CHECKED', 'PASS_CHECKED'];
  const statusOf = (o: { status?: PlateStatusName }) => o.status ?? 'ASSESSED';

  const seatsOf = (label: string): SeatResponse[] =>
    Object.entries(state[label] ?? {})
      .map(([seat, s]) => ({
        seat: Number(seat),
        allergies: s.allergies,
        noAllergy: s.noAllergy,
        orders: s.orders.map((o) => {
          const dish = dishes.find((d) => d.id === o.dishId)!;
          return {
            ...o,
            ...(o.override ? { approved: o.override } : {}),
            status: statusOf(o),
            outcome: assess({ dish, guest: s.allergies, choices: o.choices }).outcome,
          };
        }),
      }))
      .sort((a, b) => a.seat - b.seat);

  // Drinks per table: [dishId, seat, quantity]; plates come from the seats.
  const drinks: Record<string, { dishId: string; seat: number; quantity: number }[]> = {};
  const payments: Record<string, PaymentInput[]> = {};
  let receiptNo = 1;
  // Drinks from tables still to pour, oldest first.
  let toPour: BarQueueItem[] = [];
  // Paid bills since the last day close, and the closes, newest first.
  let paidToday: ReportBill[] = [];
  // Every bill paid in this session, kept after the day close for the revenue report.
  const sold: RevenueBill[] = [];
  const closes: TillReportResponse[] = [];
  const report = (): TillReportResponse => {
    const f = tillFigures(paidToday);
    const open = Object.keys(payments).map((l) => billOf(l)!);
    return {
      seqFrom: (closes[0]?.seqTo ?? 0) + 1,
      seqTo: null,
      closedAt: null,
      ...f,
      payments: f.payments as TillReportResponse['payments'],
      countedCashCents: null,
      differenceCents: null,
      open: { bills: open.length, paidCents: open.reduce((s, b) => s + b.paidCents, 0) },
    };
  };
  const billOf = (label: string): TableResponse['bill'] => {
    const plates = seatsOf(label).flatMap((s) =>
      s.orders.map((o) => ({
        dishId: o.dishId,
        name: dishes.find((d) => d.id === o.dishId)!.name,
        quantity: 1,
        unitCents: DEMO_PRICES[o.dishId] ?? 0,
        vatRate: 9,
        seat: s.seat,
      })),
    );
    const poured = (drinks[label] ?? [])
      .filter((x) => x.quantity > 0)
      .map((x) => {
        const d = DEMO_DRINKS.find((y) => y.id === x.dishId)!;
        return { ...x, name: d.name, unitCents: d.priceCents, vatRate: d.vatRate };
      });
    const lines = [...plates, ...poured];
    if (lines.length === 0) return null;
    const paid = payments[label] ?? [];
    return {
      id: `bill-${label}`,
      status: 'OPEN',
      lines,
      ...billTotals(lines),
      paidCents: paid.reduce((s, p) => s + p.amountCents, 0),
      payments: paid.map((p) => ({ ...p, tenderedCents: p.tenderedCents ?? null })),
      number: null,
      closedAt: null,
    };
  };
  const table = (label: string): TableResponse => {
    const t = DEMO_TABLES.find((x) => x.label === label);
    if (!t) throw new ApiError(404, 'TABLE_NOT_FOUND');
    return {
      id: label,
      label,
      seats: t.seats,
      visitId: state[label] ? label : null,
      bySeat: seatsOf(label),
      bill: billOf(label),
    };
  };
  const seat = (label: string, n: number) => {
    state[label] ??= {};
    return (state[label][n] ??= { allergies: [], noAllergy: false, orders: [] });
  };
  const allSeats = () =>
    Object.keys(state).flatMap((label) => seatsOf(label).map((s) => ({ ...s, table: label })));
  const readKeys = new Set<string>();
  const keyOf = (a: Omit<AlertResponse, 'read'>) =>
    `${a.id}:${a.kind}:${a.result.outcome}:${a.rejected ? 'r' : ''}`;
  const alerts = (): AlertResponse[] => {
    const seats = allSeats();
    const rejected = seats.flatMap((s) =>
      s.orders.flatMap((o) => {
        const dish = dishes.find((d) => d.id === o.dishId)!;
        if (o.status !== 'REJECTED') return [];
        return [
          {
            id: o.id,
            kind: 'stop' as const,
            table: s.table,
            seat: s.seat,
            dishId: dish.id,
            dishName: dish.name,
            result: assess({ dish, guest: s.allergies, choices: o.choices }),
            rejected: { reason: o.rejectReason ?? '' },
          },
        ];
      }),
    );
    const open = orderAlerts(
      seats.map((s) => ({
        ...s,
        orders: s.orders.filter((o) => OPEN.includes(o.status) && !o.approved),
      })),
      dishes,
    ).map((a) => ({
      id: a.id,
      kind: a.kind,
      table: a.table,
      seat: a.seat,
      dishId: a.dish.id,
      dishName: a.dish.name,
      result: a.result,
    }));
    return [...rejected, ...open].map((a) => ({ ...a, read: readKeys.has(keyOf(a)) }));
  };

  // Demo order times: seeded plates a few minutes apart in the past, new ones at "now".
  const orderedAt = new Map<string, string>();
  const stamp = (id: string) => {
    if (!orderedAt.has(id))
      orderedAt.set(
        id,
        new Date(
          Date.now() - (id.startsWith('new-') ? 0 : Math.max(1, 14 - orderedAt.size * 3) * 60_000),
        ).toISOString(),
      );
    return orderedAt.get(id)!;
  };
  const tickets = (): KitchenTicketResponse[] =>
    Object.entries(state).flatMap(([table, seats]) =>
      Object.entries(seats).flatMap(([n, s]) =>
        s.allergies.length === 0
          ? []
          : s.orders.map((o) => {
              const dish = dishes.find((d) => d.id === o.dishId)!;
              const result = assess({ dish, guest: s.allergies, choices: o.choices });
              const block = o.override ? null : kitchenBlock(result);
              return {
                plateId: o.id,
                table,
                seat: Number(n),
                course: DEMO_PLACEMENT[dish.id]?.course ?? 1,
                dishName: dish.name,
                orderedAt: stamp(o.id),
                status: statusOf(o),
                outcome: result.outcome,
                block,
                allergies: result.perAllergy,
                checklist: block ? [] : kitchenChecklist(result),
                qrToken: o.id,
                waiterNote: o.note ?? null,
                overridable: block !== null,
                override: o.override ? { reason: o.override } : null,
              };
            }),
      ),
    );
  /** Moves a plate on, like the API: only from the statuses it expects. */
  const move = (
    id: string,
    from: PlateStatusName[],
    to: PlateStatusName,
    extra: { rejectReason?: string; override?: string } = {},
  ) => {
    for (const seats of Object.values(state))
      for (const s of Object.values(seats))
        for (const o of s.orders)
          if (o.id === id) {
            if (!from.includes(statusOf(o))) throw new ApiError(409, 'PLATE_STATUS_CHANGED');
            o.status = to;
            Object.assign(o, extra);
            return;
          }
    throw new ApiError(404, 'PLATE_NOT_FOUND');
  };
  const ticket = (id: string) => {
    const tk = tickets().find((x) => x.plateId === id);
    if (!tk) throw new ApiError(404, 'PLATE_NOT_FOUND');
    return tk;
  };

  const { printers, admin: printerAdmin } = createMemoryPrinters();
  const incidents = createMemoryIncidents(ME.user.name);

  return {
    admin: {
      ...createMemoryAdmin(dishes),
      ...createMemorySetup(ME.user.id),
      settings: async () => ({ passCheck }),
      allergyOptions: async () => allergyOptions,
      saveAllergyOptions: async (_, body) => (allergyOptions = structuredClone(body)),
      saveMenuLayout: async (_, body) =>
        (menuLayout = body.groups.length ? structuredClone(body) : null),
      saveSettings: async (_, body) => {
        passCheck = body.passCheck;
      },
      profile: async () => profile,
      saveProfile: async (_, body) => {
        profile = body;
        ME.locations[0]!.name = body.name;
        return body;
      },
      locations: async () => locations(),
      createLocation: async (_, { copyMenuFrom: _c, ...body }) => {
        others = [...others, { id: `loc-${nextId++}`, slug: `demo-${nextId}`, ...body }];
        return locations();
      },
      // The demo has nothing to stop: it starts fresh on every load.
      closeRestaurant: async () => {},
      saveLocation: async (_, id, body) => {
        if (id === LOCATION) profile = body;
        else others = others.map((l) => (l.id === id ? { ...l, ...body } : l));
        return locations();
      },
      ...printerAdmin,
      ...createMemoryPos(dishes),
      ...incidents.admin,
      dashboard: async (_, days) => {
        // The demo has no history: today's allergy plates stand for the period.
        const all = tickets();
        const outcomes: Record<string, number> = {};
        for (const tk of all) outcomes[tk.outcome] = (outcomes[tk.outcome] ?? 0) + 1;
        const open = (await incidents.admin.incidents(LOCATION)).incidents;
        const figures = {
          flagged: all.length,
          outcomes,
          rejected: all.filter((tk) => tk.status === 'REJECTED').length,
          served: all.filter((tk) => tk.status === 'SERVED').length,
          noKitchenCheck: 0,
          noPassCheck: passCheck ? 0 : null,
          unknown: outcomes.UNKNOWN ?? 0,
          customAllergies: 0,
          checkMinutes: null,
          serveMinutes: null,
          incidents: open.length,
          openIncidents: open.filter((i) => i.status === 'OPEN').length,
        };
        const now = new Date();
        return {
          from: new Date(now.getTime() - days * 86_400_000).toISOString(),
          to: now.toISOString(),
          days,
          locations: [{ id: LOCATION, name: 'Demo', ...figures }],
          total: figures,
          unknownItems: [],
        };
      },
    },
    kitchen: {
      tickets: async () => {
        const all = tickets();
        return {
          queue: all.filter((t) => t.status === 'ASSESSED' || t.status === 'IN_KITCHEN'),
          ready: all.filter((t) => t.status === 'CHECKED' || t.status === 'PASS_CHECKED'),
          passCheck,
          printers: printers.filter((p) => !p.receipt).length,
          posTrouble: 0,
        };
      },
      check: async (_, id, checked) => {
        const tk = ticket(id);
        if (tk.block) throw new ApiError(409, 'PLATE_BLOCKED');
        if (uncheckedItems(tk.checklist, checked).length > 0)
          throw new ApiError(400, 'CHECKLIST_INCOMPLETE');
        move(id, ['ASSESSED', 'IN_KITCHEN'], 'CHECKED');
      },
      reject: async (_, id, reason) => move(id, [...OPEN], 'REJECTED', { rejectReason: reason }),
      override: async (_, id, reason) => {
        if (!ticket(id).overridable) throw new ApiError(409, 'NOT_OVERRIDABLE');
        move(id, ['ASSESSED', 'IN_KITCHEN'], 'CHECKED', { override: reason });
      },
      passCheck: async (_, id) => move(id, ['CHECKED'], 'PASS_CHECKED'),
      serve: async (_, id) =>
        move(id, passCheck ? ['PASS_CHECKED'] : ['CHECKED', 'PASS_CHECKED'], 'SERVED'),
      reprint: async (_, id) => {
        ticket(id);
        for (const p of printers) if (!p.receipt) p.waiting++;
      },
    },
    signInLocation: async () => ({ location: { id: LOCATION, name: 'Demo' }, hasStaff: true }),
    // The demo has one person: first name "Demo", PIN 1234.
    loginPin: async (body) => {
      if (body.name.trim().toLowerCase() !== 'demo' || body.pin !== '1234')
        throw new ApiError(401, 'PIN_INVALID');
      return {
        token: 'memory',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        me: ME,
      };
    },
    signup: async () => ({
      token: 'memory',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      me: ME,
    }),
    me: async () => structuredClone(ME),
    setAvatar: async (body) => {
      ME.user.avatar = body.avatar;
      return body;
    },
    guestMenu: async (slug, _, avoid) => {
      if (slug !== 'demo') throw new ApiError(404, 'LOCATION_NOT_FOUND');
      const guest = avoid.map((allergen) => ({ allergen, severity: 'ALLERGY' as const }));
      return {
        location: { name: 'Brasserie De Haven' },
        published: true,
        cards: [],
        dishes: dishes.map((dish) => {
          const base = { id: dish.id, name: dish.name, course: 1 };
          if (guest.length === 0) return base;
          const r = assess({ dish, guest });
          return {
            ...base,
            outcome: r.outcome,
            changes: r.modifications.map((m) => ({
              action: m.action,
              componentName: m.componentName,
              ...(m.substitute ? { substituteName: m.substitute.name } : {}),
            })),
          };
        }),
      };
    },
    floors: async () => {
      const all = alerts();
      return DEMO_FLOORS.map((f) => ({
        id: f,
        name: f,
        tables: DEMO_TABLES.filter((t) => t.floor === f).map((t) => {
          const seats = seatsOf(t.label);
          return {
            id: t.label,
            label: t.label,
            seats: t.seats,
            shape: t.seats === 2 ? 'ROUND' : 'SQUARE',
            guests: seats.length,
            allergyGuests: seats.filter((s) => s.allergies.length > 0).length,
            openAlerts: all.filter((a) => a.table === t.label).length,
            position: null,
            size: null,
            rotation: 0,
          } as const;
        }),
      }));
    },
    menu: async () => ({
      dishes: dishes.map((d) => ({
        ...d,
        ...(DEMO_PLACEMENT[d.id] ?? { course: 0, category: null, subcategory: null }),
        priceCents: DEMO_PRICES[d.id] ?? null,
      })),
      cards: [],
      ingredients: DEMO_INGREDIENTS,
      allergyOptions,
      drinks: DEMO_DRINKS.map(({ vatRate: _, ...d }) => d),
      layout: menuLayout,
    }),
    table: async (_, label) => table(label),
    alerts: async () => alerts(),
    markAlertsRead: async (_, __, ids) => {
      for (const a of alerts()) if (!ids || ids.includes(a.id)) readKeys.add(keyOf(a));
      return alerts();
    },
    saveSeat: async (_, label, n, body) => {
      table(label);
      const s = seat(label, n);
      s.allergies = body.allergies as DemoSeat['allergies'];
      s.noAllergy = body.allergies.length === 0 && !!body.noAllergy;
      return table(label);
    },
    order: async (_, label, n, dishId, note, choices) => {
      table(label);
      const s = seat(label, n);
      const dish = dishes.find((d) => d.id === dishId)!;
      if (assess({ dish, guest: s.allergies, choices }).outcome === 'DO_NOT_SERVE' && !note?.trim())
        throw new ApiError(400, 'NOTE_REQUIRED');
      s.orders.push({
        id: `new-${nextId++}`,
        dishId,
        ...(note?.trim() ? { note: note.trim() } : {}),
        ...(choices?.length ? { choices } : {}),
      });
      return table(label);
    },
    addDrink: async (_, label, n, dishId) => {
      table(label);
      const s = seat(label, n);
      const drink = DEMO_DRINKS.find((d) => d.id === dishId);
      if (!drink) throw new ApiError(404, 'DISH_NOT_FOUND');
      if (assessDrink(drink, s.allergies).outcome === 'DO_NOT_SERVE')
        throw new ApiError(409, 'DRINK_NOT_SAFE');
      const list = (drinks[label] ??= []);
      const line = list.find((x) => x.dishId === dishId && x.seat === n);
      if (line) line.quantity++;
      else list.push({ dishId, seat: n, quantity: 1 });
      const d = DEMO_DRINKS.find((x) => x.id === dishId)!;
      toPour.push({
        lineId: `line-${nextId++}`,
        table: label,
        seat: n,
        name: d.name,
        quantity: 1,
        createdAt: new Date().toISOString(),
      });
      return table(label);
    },
    correctBill: async (_, label, body) => {
      const line = drinks[label]?.find((x) => x.dishId === body.dishId && x.seat === body.seat);
      if (!line || line.quantity < 1) throw new ApiError(404, 'LINE_NOT_FOUND');
      line.quantity--;
      const name = DEMO_DRINKS.find((x) => x.id === body.dishId)!.name;
      const i = toPour.findLastIndex(
        (x) => x.table === label && x.seat === body.seat && x.name === name,
      );
      if (i >= 0) toPour.splice(i, 1);
      return table(label);
    },
    pay: async (_, label, input) => {
      const bill = billOf(label);
      if (!bill) throw new ApiError(404, 'BILL_NOT_FOUND');
      if (input.amountCents > bill.totalCents - bill.paidCents)
        throw new ApiError(400, 'AMOUNT_TOO_HIGH');
      (payments[label] ??= []).push(input);
      const after = billOf(label)!;
      if (after.paidCents < after.totalCents) return { bill: after, table: table(label) };
      // Paid in full: the table is free again, as on the server.
      // billOf keeps each line's btw rate, which the response type leaves out.
      paidToday.push({
        lines: after.lines as unknown as ReportBill['lines'],
        payments: after.payments,
      });
      sold.push({
        lines: after.lines as unknown as RevenueBill['lines'],
        payments: after.payments,
        closedAt: new Date(),
      });
      delete state[label];
      delete drinks[label];
      toPour = toPour.filter((x) => x.table !== label);
      delete payments[label];
      const done = {
        ...after,
        status: 'PAID' as const,
        number: receiptNo++,
        closedAt: new Date().toISOString(),
      };
      return { bill: done, table: table(label) };
    },
    sellAtBar: async (_, sale) => {
      const lines = sale.lines.map((l) => {
        const d = DEMO_DRINKS.find((x) => x.id === l.dishId);
        if (!d) throw new ApiError(404, 'DISH_NOT_FOUND');
        return {
          dishId: d.id,
          name: d.name,
          quantity: l.quantity,
          unitCents: d.priceCents,
          vatRate: d.vatRate,
          seat: null,
        };
      });
      const totals = billTotals(lines);
      if (sale.payment.amountCents !== totals.totalCents)
        throw new ApiError(400, 'AMOUNT_NOT_TOTAL');
      paidToday.push({ lines, payments: [sale.payment] });
      sold.push({ lines, payments: [sale.payment], closedAt: new Date() });
      return {
        id: `bar-${receiptNo}`,
        status: 'PAID',
        lines: lines.map(({ vatRate: _, ...l }) => l),
        ...totals,
        paidCents: totals.totalCents,
        payments: [{ ...sale.payment, tenderedCents: sale.payment.tenderedCents ?? null }],
        number: receiptNo++,
        closedAt: new Date().toISOString(),
      };
    },
    barQueue: async () => [...toPour],
    pour: async (_, lineId) => {
      if (!toPour.some((x) => x.lineId === lineId)) throw new ApiError(404, 'LINE_NOT_FOUND');
      toPour = toPour.filter((x) => x.lineId !== lineId);
      return [...toPour];
    },
    tillReport: async () => report(),
    closeDay: async (_, countedCashCents) => {
      const r = report();
      const closed = {
        ...r,
        seqTo: r.seqFrom + 1,
        closedAt: new Date().toISOString(),
        countedCashCents,
        differenceCents: countedCashCents - r.expectedCashCents,
      };
      closes.unshift(closed);
      paidToday = [];
      return closed;
    },
    tillCloses: async () => [...closes],
    revenue: async (_, q) => {
      const f = revenueFigures(sold, q.from, q.to);
      return { ...q, ...f, payments: f.payments as RevenueResponse['payments'] };
    },
    printReceipt: async () => {
      const till = printers.filter((p) => p.receipt);
      for (const p of till) p.waiting++;
      return { printers: till.length };
    },
    openDrawer: async () => {
      const till = printers.filter((p) => p.receipt);
      for (const p of till) p.waiting++;
      return { printers: till.length };
    },
    auditfile: async (_, q) =>
      new Blob([`<auditfile><startDate>${q.from}</startDate></auditfile>`], {
        type: 'application/xml',
      }),
    reportIncident: async (_, label, body) => {
      table(label);
      return incidents.report(label, body);
    },
    cancelOrder: async (_, label, plateId) => {
      const s = Object.values(state[label] ?? {}).find((x) =>
        x.orders.some((o) => o.id === plateId),
      );
      const o = s?.orders.find((x) => x.id === plateId);
      if (!s || !o || !['ASSESSED', 'REJECTED'].includes(statusOf(o)))
        throw new ApiError(404, 'ORDER_NOT_FOUND');
      s.orders = s.orders.filter((x) => x.id !== plateId);
      return table(label);
    },
  };
}
