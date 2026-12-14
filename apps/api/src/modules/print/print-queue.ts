import type { TenantTx } from '@plateguard/db';

/**
 * Queues the allergy ticket of a new plate for every active kitchen printer of the location, in
 * the order's own transaction: the order and its ticket exist together, or not at all. Plates for
 * guests without allergies need no ticket.
 */
export async function queueAllergyTicket(
  tx: TenantTx,
  locationId: string,
  guestId: string,
  plateId: string,
): Promise<void> {
  const allergies = await tx.guestAllergy.count({ where: { guestId } });
  if (allergies === 0) return;
  const printers = await tx.integrationConnection.findMany({
    where: { locationId, kind: 'PRINTER', status: 'ACTIVE', capabilities: { has: 'print.ticket' } },
    select: { id: true },
  });
  if (printers.length === 0) return;
  await tx.printJob.createMany({
    data: printers.map((p) => ({
      locationId,
      connectionId: p.id,
      plateId,
      kind: 'TICKET' as const,
    })),
  });
}

/** The receipt printers of a location: the ones at the till, with the cash drawer. */
function receiptPrinters(tx: TenantTx, locationId: string) {
  return tx.integrationConnection.findMany({
    where: {
      locationId,
      kind: 'PRINTER',
      status: 'ACTIVE',
      capabilities: { has: 'print.receipt' },
    },
    select: { id: true },
  });
}

/**
 * Opens the cash drawer: a job for each receipt printer, and a journal entry, so every opening
 * (a cash payment, or "no sale") is on record. Answers how many printers got it; with none,
 * nothing is written.
 */
export async function openDrawer(
  tx: TenantTx,
  d: { locationId: string; userId: string; billId: string | null },
): Promise<number> {
  const printers = await receiptPrinters(tx, d.locationId);
  if (printers.length === 0) return 0;
  await tx.printJob.createMany({
    data: printers.map((p) => ({
      locationId: d.locationId,
      connectionId: p.id,
      billId: d.billId,
      kind: 'DRAWER' as const,
    })),
  });
  await tx.tillJournal.create({
    data: {
      locationId: d.locationId,
      kind: 'DRAWER',
      billId: d.billId,
      userId: d.userId,
      payload: { reason: d.billId ? 'CASH_PAYMENT' : 'NO_SALE' },
    },
  });
  return printers.length;
}

/** The receipt of a paid bill on every receipt printer. Answers how many printers got it. */
export async function queueReceipt(
  tx: TenantTx,
  d: { locationId: string; billId: string },
): Promise<number> {
  const printers = await receiptPrinters(tx, d.locationId);
  await tx.printJob.createMany({
    data: printers.map((p) => ({
      locationId: d.locationId,
      connectionId: p.id,
      billId: d.billId,
      kind: 'RECEIPT' as const,
    })),
  });
  return printers.length;
}
