import type { Prisma, TenantTx } from '@plateguard/db';
import { amountDue, billTotals, revenueFigures, tillFigures } from '@plateguard/domain';
import { startOfDay } from '../incident/visit.repository.js';
import { openDrawer } from '../print/print-queue.js';
import type {
  BarQueueItem,
  BillResponse,
  PaymentInput,
  RevenueResponse,
  TillReportResponse,
} from '@plateguard/contracts';

/**
 * The till inside an order transaction. Nothing here reads or writes an allergy: a line knows a
 * dish and a seat number, never a guest (see the Till section of the schema).
 */

/** The open bill of a visit at a table, made on its first line. */
export async function billOfVisit(
  tx: TenantTx,
  locationId: string,
  visitId: string,
  label: string,
  userId: string,
): Promise<string> {
  const bill = await tx.bill.upsert({
    where: { visitId },
    update: {},
    create: { locationId, visitId, label, openedById: userId },
  });
  return bill.id;
}

/** Writes an entry in the numbered journal. */
export function journal(
  tx: TenantTx,
  e: {
    locationId: string;
    kind: string;
    userId: string;
    billId?: string;
    payload: Prisma.InputJsonValue;
  },
) {
  return tx.tillJournal.create({ data: e });
}

export async function addLine(
  tx: TenantTx,
  line: {
    billId: string;
    locationId: string;
    dishId: string;
    name: string;
    unitCents: number;
    vatRate: number;
    seat: number | null;
    userId: string;
    quantity?: number;
  },
): Promise<void> {
  const { userId, quantity = 1, ...data } = line;
  const row = await tx.billLine.create({ data: { ...data, quantity, createdById: userId } });
  await journal(tx, {
    locationId: line.locationId,
    kind: 'LINE',
    userId,
    billId: line.billId,
    payload: {
      lineId: row.id,
      name: row.name,
      quantity,
      unitCents: row.unitCents,
      vatRate: row.vatRate,
      seat: row.seat,
    },
  });
}

/**
 * Takes one dish off a bill with a correction line: the latest line for this dish and seat that
 * was not corrected yet. Does nothing when the bill has none (an order from a linked POS).
 */
export async function correctLine(
  tx: TenantTx,
  c: { visitId: string; dishId: string; seat: number | null; reason: string; userId: string },
): Promise<boolean> {
  const bill = await tx.bill.findUnique({
    where: { visitId: c.visitId },
    include: { lines: true },
  });
  if (!bill || bill.status !== 'OPEN') return false;
  const corrected = new Set(bill.lines.map((l) => l.correctsId));
  const line = bill.lines
    .filter(
      (l) => l.dishId === c.dishId && l.seat === c.seat && l.quantity > 0 && !corrected.has(l.id),
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (!line) return false;
  const row = await tx.billLine.create({
    data: {
      billId: bill.id,
      locationId: bill.locationId,
      dishId: line.dishId,
      name: line.name,
      quantity: -line.quantity,
      unitCents: line.unitCents,
      vatRate: line.vatRate,
      seat: line.seat,
      correctsId: line.id,
      reason: c.reason,
      createdById: c.userId,
    },
  });
  await journal(tx, {
    locationId: bill.locationId,
    kind: 'CORRECTION',
    userId: c.userId,
    billId: bill.id,
    payload: { lineId: row.id, correctsId: line.id, quantity: row.quantity, reason: c.reason },
  });
  return true;
}

/** The bill as the table screen shows it: equal lines added up, corrected ones gone. */
export async function billView(
  tx: TenantTx,
  where: { visitId: string } | { id: string },
): Promise<BillResponse | null> {
  const bill = await tx.bill.findUnique({
    where,
    include: {
      lines: { orderBy: { createdAt: 'asc' } },
      payments: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!bill) return null;
  const grouped = new Map<string, BillResponse['lines'][number]>();
  for (const l of bill.lines) {
    const key = `${l.seat}|${l.dishId}|${l.name}|${l.unitCents}`;
    const g = grouped.get(key);
    if (g) g.quantity += l.quantity;
    else
      grouped.set(key, {
        dishId: l.dishId,
        name: l.name,
        quantity: l.quantity,
        unitCents: l.unitCents,
        seat: l.seat,
      });
  }
  const { totalCents, vat } = billTotals(bill.lines);
  return {
    id: bill.id,
    status: bill.status,
    lines: [...grouped.values()].filter((l) => l.quantity !== 0),
    totalCents,
    vat,
    paidCents: bill.payments.reduce((s, p) => s + p.amountCents, 0),
    payments: bill.payments.map((p) => ({
      method: p.method,
      amountCents: p.amountCents,
      tipCents: p.tipCents,
      tenderedCents: p.tenderedCents,
    })),
    number: bill.number,
    closedAt: bill.closedAt?.toISOString() ?? null,
  };
}

/**
 * Takes a payment on an open bill. Paid in full, the bill gets its receipt number (the journal
 * number of that payment) and a table's visit closes, so the table is free again.
 */
export async function pay(
  tx: TenantTx,
  p: { billId: string; input: PaymentInput; userId: string; drawer?: boolean },
): Promise<'NO_BILL' | 'TOO_MUCH' | 'PART' | 'PAID'> {
  // Two devices paying the same bill at once must not both see the old amount due.
  await tx.$executeRaw`SELECT 1 FROM bill WHERE id = ${p.billId}::uuid FOR UPDATE`;
  const bill = await tx.bill.findUnique({
    where: { id: p.billId },
    include: { lines: true, payments: true },
  });
  if (!bill || bill.status !== 'OPEN') return 'NO_BILL';
  const due = amountDue(
    billTotals(bill.lines).totalCents,
    bill.payments.map((x) => x.amountCents),
  );
  if (p.input.amountCents > due) return 'TOO_MUCH';
  const { method, amountCents, tipCents, tenderedCents } = p.input;
  const row = await tx.payment.create({
    data: {
      billId: bill.id,
      locationId: bill.locationId,
      method,
      amountCents,
      tipCents,
      tenderedCents: tenderedCents ?? null,
      createdById: p.userId,
    },
  });
  const entry = await journal(tx, {
    locationId: bill.locationId,
    kind: 'PAYMENT',
    userId: p.userId,
    billId: bill.id,
    payload: {
      paymentId: row.id,
      method,
      amountCents,
      tipCents,
      tenderedCents: tenderedCents ?? null,
    },
  });
  // Cash goes in the drawer: it opens on the receipt printer, if there is one.
  if (method === 'CASH' && p.drawer !== false)
    await openDrawer(tx, { locationId: bill.locationId, userId: p.userId, billId: bill.id });
  if (amountCents < due) return 'PART';
  const now = new Date();
  await tx.bill.update({
    where: { id: bill.id },
    data: { status: 'PAID', closedAt: now, number: entry.seq },
  });
  if (bill.visitId) await tx.visit.update({ where: { id: bill.visitId }, data: { closedAt: now } });
  return 'PAID';
}

/** An offline sale older than this gets the time it reached the server: the clock was wrong. */
const SOLD_AT_MAX_AGE_MS = 30 * 86_400_000;

/**
 * A sale at the bar, paid at once: a bill without a table, its lines and the payment in one
 * transaction, so an unpaid bar sale never exists. The payment must be the exact total. A sale
 * whose clientRef is already booked (a device sending its offline sales again) answers that bill.
 */
export async function sellAtBar(
  tx: TenantTx,
  s: {
    locationId: string;
    lines: { dishId: string; quantity: number }[];
    payment: PaymentInput;
    clientRef?: string;
    soldAt?: string;
    userId: string;
  },
): Promise<{ billId: string } | 'DISH_NOT_FOUND' | 'WRONG_AMOUNT'> {
  if (s.clientRef) {
    const done = await tx.bill.findFirst({
      where: { locationId: s.locationId, clientRef: s.clientRef },
    });
    if (done) return { billId: done.id };
  }
  const ids = [...new Set(s.lines.map((l) => l.dishId))];
  const dishes = await tx.dish.findMany({
    where: { id: { in: ids }, locationId: s.locationId, kind: 'DRINK', deletedAt: null },
  });
  if (dishes.length !== ids.length) return 'DISH_NOT_FOUND';
  const dishOf = new Map(dishes.map((d) => [d.id, d]));
  const total = s.lines.reduce(
    (t, l) => t + l.quantity * (dishOf.get(l.dishId)!.priceCents ?? 0),
    0,
  );
  if (s.payment.amountCents !== total) return 'WRONG_AMOUNT';
  const bill = await tx.bill.create({
    data: {
      locationId: s.locationId,
      label: 'Bar',
      openedById: s.userId,
      clientRef: s.clientRef ?? null,
    },
  });
  for (const l of s.lines) {
    const d = dishOf.get(l.dishId)!;
    await addLine(tx, {
      billId: bill.id,
      locationId: s.locationId,
      dishId: d.id,
      name: d.name,
      unitCents: d.priceCents ?? 0,
      vatRate: d.vatRate,
      seat: null,
      quantity: l.quantity,
      userId: s.userId,
    });
  }
  // shortcut: a cash sale made offline does not open the drawer once it is sent (the money went
  // in by hand meanwhile), so that opening is not on record; record it when the till has a bridge.
  const paid = await pay(tx, {
    billId: bill.id,
    input: s.payment,
    userId: s.userId,
    drawer: !s.soldAt,
  });
  if (paid !== 'PAID') throw new Error(`Bar sale not paid in full: ${paid}`);
  // A sale made offline keeps the moment it was made; the journal keeps when it was booked.
  const soldAt = s.soldAt ? new Date(s.soldAt) : null;
  const age = soldAt ? Date.now() - soldAt.getTime() : -1;
  if (soldAt && age > 0 && age < SOLD_AT_MAX_AGE_MS)
    await tx.bill.update({ where: { id: bill.id }, data: { openedAt: soldAt, closedAt: soldAt } });
  return { billId: bill.id };
}

/**
 * The till since the last day close: the bills paid in it (their receipt number is a journal
 * number after that close) and how many are still open.
 */
export async function tillReport(tx: TenantTx, locationId: string): Promise<TillReportResponse> {
  const last = await tx.tillClose.findFirst({ where: { locationId }, orderBy: { seqTo: 'desc' } });
  const seqFrom = (last?.seqTo ?? 0) + 1;
  const [paid, open] = await Promise.all([
    tx.bill.findMany({
      where: { locationId, status: 'PAID', number: { gte: seqFrom } },
      include: { lines: true, payments: true },
    }),
    tx.bill.findMany({ where: { locationId, status: 'OPEN' }, include: { payments: true } }),
  ]);
  const f = tillFigures(paid);
  return {
    seqFrom,
    seqTo: null,
    closedAt: null,
    ...f,
    payments: f.payments as TillReportResponse['payments'],
    countedCashCents: null,
    differenceCents: null,
    open: {
      bills: open.length,
      paidCents: open.flatMap((b) => b.payments).reduce((s, p) => s + p.amountCents, 0),
    },
  };
}

/**
 * Closes the day: the report up to this moment, with the cash counted, as a journal entry and a
 * close that is never changed. Holds the journal lock, so no payment slips in between.
 */
export async function closeDay(
  tx: TenantTx,
  c: { locationId: string; countedCashCents: number; userId: string },
): Promise<TillReportResponse> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'till_journal:' + c.locationId}))`;
  const r = await tillReport(tx, c.locationId);
  const differenceCents = c.countedCashCents - r.expectedCashCents;
  const entry = await journal(tx, {
    locationId: c.locationId,
    kind: 'CLOSE',
    userId: c.userId,
    payload: {
      totalCents: r.totalCents,
      expectedCashCents: r.expectedCashCents,
      countedCashCents: c.countedCashCents,
    },
  });
  const closedAt = new Date();
  const report: TillReportResponse = {
    ...r,
    seqTo: entry.seq,
    closedAt: closedAt.toISOString(),
    countedCashCents: c.countedCashCents,
    differenceCents,
  };
  await tx.tillClose.create({
    data: {
      locationId: c.locationId,
      seqFrom: r.seqFrom,
      seqTo: entry.seq,
      countedCashCents: c.countedCashCents,
      report: report as unknown as Prisma.InputJsonValue,
      closedById: c.userId,
      closedAt,
    },
  });
  return report;
}

/** Turnover of the bills paid on the days from..to (Amsterdam days, both included). */
export async function revenue(
  tx: TenantTx,
  q: { locationId: string; from: string; to: string },
): Promise<RevenueResponse> {
  const dayAfter = new Date(Date.parse(`${q.to}T00:00:00Z`) + 86_400_000).toISOString();
  const bills = await tx.bill.findMany({
    where: {
      locationId: q.locationId,
      status: 'PAID',
      closedAt: { gte: startOfDay(q.from), lt: startOfDay(dayAfter.slice(0, 10)) },
    },
    include: { lines: true, payments: true },
  });
  const f = revenueFigures(
    bills.map((b) => ({ ...b, closedAt: b.closedAt! })),
    q.from,
    q.to,
  );
  return {
    from: q.from,
    to: q.to,
    ...f,
    payments: f.payments as RevenueResponse['payments'],
  };
}

/** Earlier day closes, newest first, as they were reported then. */
export async function tillCloses(tx: TenantTx, locationId: string): Promise<TillReportResponse[]> {
  const rows = await tx.tillClose.findMany({
    where: { locationId },
    orderBy: { seqTo: 'desc' },
    take: 31,
  });
  return rows.map((r) => r.report as unknown as TillReportResponse);
}

/**
 * What the bar still has to pour: drinks rung up at tables with an open bill, not taken off with
 * a correction and not marked poured. Drinks sold at the bar itself are handed over at once.
 */
export async function barQueue(tx: TenantTx, locationId: string): Promise<BarQueueItem[]> {
  const drinks = await tx.dish.findMany({
    where: { locationId, kind: 'DRINK' },
    select: { id: true },
  });
  const lines = await tx.billLine.findMany({
    where: {
      locationId,
      quantity: { gt: 0 },
      dishId: { in: drinks.map((d) => d.id) },
      bill: { status: 'OPEN', visitId: { not: null } },
    },
    include: { bill: { select: { label: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const ids = lines.map((l) => l.id);
  const [corrected, poured] = await Promise.all([
    tx.billLine.findMany({ where: { correctsId: { in: ids } }, select: { correctsId: true } }),
    tx.barPour.findMany({ where: { billLineId: { in: ids } }, select: { billLineId: true } }),
  ]);
  const gone = new Set([...corrected.map((c) => c.correctsId), ...poured.map((p) => p.billLineId)]);
  return lines
    .filter((l) => !gone.has(l.id))
    .map((l) => ({
      lineId: l.id,
      table: l.bill.label,
      seat: l.seat,
      name: l.name,
      quantity: l.quantity,
      createdAt: l.createdAt.toISOString(),
    }));
}

/** Marks a drink from a table as poured; false when it is no line of this location. */
export async function pour(
  tx: TenantTx,
  p: { locationId: string; lineId: string; userId: string },
): Promise<boolean> {
  const line = await tx.billLine.findFirst({ where: { id: p.lineId, locationId: p.locationId } });
  if (!line) return false;
  // Two bar tablets tapping the same drink: the second tap changes nothing.
  await tx.barPour.createMany({
    data: [{ billLineId: line.id, locationId: p.locationId, pouredById: p.userId }],
    skipDuplicates: true,
  });
  return true;
}
