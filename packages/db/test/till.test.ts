/**
 * The till tables in the database: journal numbers without gaps per location, append-only
 * lines, payments and journal, and tenant isolation. Needs a migrated database.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient, withTenant } from '../src/index.js';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('till', () => {
  const prisma = new PrismaClient();
  const org = randomUUID();
  const locA = randomUUID();
  const locB = randomUUID();
  const user = randomUUID();
  const ctxA = { organizationId: org, locationIds: [locA], userId: user };

  beforeAll(async () => {
    await prisma.organization.create({ data: { id: org, name: 'till org', plan: 'test' } });
    for (const id of [locA, locB])
      await prisma.location.create({
        data: { id, organizationId: org, name: `loc ${id}`, slug: `till-${id}` },
      });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const journal = (locationId: string) =>
    prisma.tillJournal.create({ data: { locationId, kind: 'DRAWER_OPEN', userId: user } });

  it('numbers the journal 1, 2, 3 per location, also when tills write at the same time', async () => {
    await Promise.all(Array.from({ length: 8 }, () => journal(locA)));
    await journal(locB);
    const seqA = await prisma.tillJournal.findMany({
      where: { locationId: locA },
      select: { seq: true },
      orderBy: { seq: 'asc' },
    });
    expect(seqA.map((r) => r.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const seqB = await prisma.tillJournal.findMany({ where: { locationId: locB } });
    expect(seqB.map((r) => r.seq)).toEqual([1]);
  });

  it('never changes or deletes a line, a payment or a journal entry, not even the owner', async () => {
    const bill = await prisma.bill.create({
      data: { locationId: locA, label: 'Bar', openedById: user },
    });
    const line = await prisma.billLine.create({
      data: {
        billId: bill.id,
        locationId: locA,
        name: 'Bier',
        quantity: 1,
        unitCents: 450,
        vatRate: 21,
        createdById: user,
      },
    });
    const payment = await prisma.payment.create({
      data: {
        billId: bill.id,
        locationId: locA,
        method: 'CASH',
        amountCents: 450,
        createdById: user,
      },
    });
    const entry = await prisma.tillJournal.findFirstOrThrow({ where: { locationId: locA } });
    await expect(
      prisma.billLine.update({ where: { id: line.id }, data: { unitCents: 1 } }),
    ).rejects.toThrow(/append-only/);
    await expect(prisma.payment.delete({ where: { id: payment.id } })).rejects.toThrow(
      /append-only/,
    );
    await expect(prisma.tillJournal.delete({ where: { id: entry.id } })).rejects.toThrow(
      /append-only/,
    );
    // The bill itself may change: it is closed and gets its number.
    await prisma.bill.update({ where: { id: bill.id }, data: { status: 'PAID', number: 9 } });
  });

  it('refuses a btw rate that does not exist in the Netherlands', async () => {
    const bill = await prisma.bill.create({
      data: { locationId: locA, label: 'Bar', openedById: user },
    });
    await expect(
      prisma.billLine.create({
        data: {
          billId: bill.id,
          locationId: locA,
          name: 'Wijn',
          quantity: 1,
          unitCents: 600,
          vatRate: 19,
          createdById: user,
        },
      }),
    ).rejects.toThrow(/vat_rate_check/);
  });

  it('shows a tenant only the till of its own locations', async () => {
    const seen = await withTenant(prisma, ctxA, (tx) =>
      tx.tillJournal.findMany({ select: { locationId: true } }),
    );
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.locationId === locA)).toBe(true);
    await expect(
      withTenant(prisma, ctxA, (tx) =>
        tx.tillJournal.create({ data: { locationId: locB, kind: 'DRAWER_OPEN', userId: user } }),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
