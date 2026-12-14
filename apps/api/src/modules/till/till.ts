import type { Prisma, TenantTx } from '@plateguard/db';
import { amountDue, billTotals } from '@plateguard/domain';
import type { BillResponse, PaymentInput } from '@plateguard/contracts';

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
  },
): Promise<void> {
  const { userId, ...data } = line;
  const row = await tx.billLine.create({ data: { ...data, quantity: 1, createdById: userId } });
  await journal(tx, {
    locationId: line.locationId,
    kind: 'LINE',
    userId,
    billId: line.billId,
    payload: {
      lineId: row.id,
      name: row.name,
      quantity: 1,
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
export async function billView(tx: TenantTx, visitId: string): Promise<BillResponse | null> {
  const bill = await tx.bill.findUnique({
    where: { visitId },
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
 * Takes a payment on the open bill of a visit. Paid in full, the bill gets its receipt number
 * (the journal number of that payment) and the visit closes, so the table is free again.
 */
export async function pay(
  tx: TenantTx,
  p: { visitId: string; input: PaymentInput; userId: string },
): Promise<'NO_BILL' | 'TOO_MUCH' | 'PART' | 'PAID'> {
  const found = await tx.bill.findUnique({ where: { visitId: p.visitId }, select: { id: true } });
  if (!found) return 'NO_BILL';
  // Two devices paying the same bill at once must not both see the old amount due.
  await tx.$executeRaw`SELECT 1 FROM bill WHERE id = ${found.id}::uuid FOR UPDATE`;
  const bill = await tx.bill.findUniqueOrThrow({
    where: { id: found.id },
    include: { lines: true, payments: true },
  });
  if (bill.status !== 'OPEN') return 'NO_BILL';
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
  if (amountCents < due) return 'PART';
  const now = new Date();
  await tx.bill.update({
    where: { id: bill.id },
    data: { status: 'PAID', closedAt: now, number: entry.seq },
  });
  await tx.visit.update({ where: { id: p.visitId }, data: { closedAt: now } });
  return 'PAID';
}
