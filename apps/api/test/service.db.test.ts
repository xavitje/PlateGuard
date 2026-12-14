import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
/**
 * The service flow against a migrated database: seats, orders with a stored assessment,
 * alerts only from orders, cancelling, and tenant isolation. Skipped without DATABASE_URL.
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/prisma.service.js';
import { MenuRepository } from '../src/modules/service/menu.repository.js';
import { ServiceRepository } from '../src/modules/service/service.repository.js';
import { ServiceService } from '../src/modules/service/service.service.js';

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)('service flow', () => {
  const prisma = new PrismaService();
  const db = prisma.system();
  const service = new ServiceService(new ServiceRepository(prisma), new MenuRepository(prisma));
  const org = randomUUID();
  const loc: string = randomUUID();
  const otherOrg = randomUUID();
  const otherLoc: string = randomUUID();
  const user: string = randomUUID();
  const ctx = { organizationId: org, locationIds: [loc], userId: user };
  let salad = '';
  let soup = '';
  let croutonsId = '';

  beforeAll(async () => {
    await db.user.create({ data: { id: user, name: 'Test waiter' } });
    for (const [o, l] of [
      [org, loc],
      [otherOrg, otherLoc],
    ] as const) {
      await db.organization.create({ data: { id: o, name: 'Test', plan: 'test' } });
      await db.location.create({
        data: { id: l, organizationId: o, name: 'Test', slug: `s-${l}` },
      });
      const floor = await db.floor.create({
        data: { locationId: l, name: 'Inside', sortOrder: 0 },
      });
      await db.servicePoint.create({
        data: { locationId: l, floorId: floor.id, label: '4', seats: 2, qrToken: `q-${l}` },
      });
    }
    const verified = { verifiedAt: new Date(), verifiedSource: 'test' };
    const bread = await db.ingredient.create({
      data: { organizationId: org, name: 'Bread', contains: ['GLUTEN_WHEAT'], ...verified },
    });
    const tomato = await db.ingredient.create({
      data: { organizationId: org, name: 'Tomato', contains: [], mayContain: [], ...verified },
    });
    const croutons = await db.component.create({ data: { organizationId: org, name: 'Croutons' } });
    croutonsId = croutons.id;
    const soupC = await db.component.create({ data: { organizationId: org, name: 'Soup' } });
    await db.componentIngredient.createMany({
      data: [
        { organizationId: org, componentId: croutons.id, ingredientId: bread.id },
        { organizationId: org, componentId: soupC.id, ingredientId: tomato.id },
      ],
    });
    salad = (await db.dish.create({ data: { locationId: loc, name: 'Salad', course: 1 } })).id;
    soup = (await db.dish.create({ data: { locationId: loc, name: 'Soup', course: 1 } })).id;
    await db.dishComponent.createMany({
      data: [
        { locationId: loc, dishId: salad, componentId: croutons.id },
        { locationId: loc, dishId: soup, componentId: soupC.id },
      ],
    });
  });

  afterAll(() => prisma.onModuleDestroy());

  it('raises no alert before anything is ordered', async () => {
    await service.saveSeat(
      ctx,
      loc,
      '4',
      1,
      {
        allergies: [{ allergen: 'GLUTEN', severity: 'SEVERE' }],
        noAllergy: false,
      },
      user,
    );
    expect(await service.alerts(ctx, loc, 'en', user)).toEqual([]);
    const [floor] = await service.floors(ctx, loc);
    expect(floor?.tables[0]).toMatchObject({ guests: 1, allergyGuests: 1, openAlerts: 0 });
  });

  it('stores the order with its assessment, and alerts when it cannot be served', async () => {
    // Ordering a dish the guest must not have takes a note from the waiter.
    await expect(service.order(ctx, loc, '4', 1, salad, user)).rejects.toMatchObject({
      response: { code: 'NOTE_REQUIRED' },
    });
    await expect(service.order(ctx, loc, '4', 1, salad, user, '  ')).rejects.toThrow();
    const table = await service.order(ctx, loc, '4', 1, salad, user, ' Guest insists ');
    const line = table.bySeat[0]?.orders[0];
    expect(line).toMatchObject({ dishId: salad, outcome: 'DO_NOT_SERVE', note: 'Guest insists' });
    const stored = await db.assessment.findUnique({ where: { plateId: line!.id } });
    expect(stored?.outcome).toBe('DO_NOT_SERVE');
    const event = await db.auditEvent.findFirst({
      where: { entityId: line!.id, type: 'order.created' },
    });
    expect(event?.payload).toMatchObject({ outcome: 'DO_NOT_SERVE', note: 'Guest insists' });
    await service.order(ctx, loc, '4', 1, soup, user);
    const alerts = await service.alerts(ctx, loc, 'en', user);
    expect(alerts.map((a) => [a.table, a.seat, a.dishName, a.kind])).toEqual([
      ['4', 1, 'Salad', 'stop'],
    ]);
  });

  it('an opened alert stays, marked read for that person only', async () => {
    const [alert] = await service.alerts(ctx, loc, 'en', user);
    expect(alert?.read).toBe(false);
    const after = await service.markAlertsRead(ctx, loc, 'en', user, [alert!.id]);
    expect(after.map((a) => [a.id, a.read])).toEqual([[alert!.id, true]]);
    // Someone else still sees it unread; "mark all" reads it for them too.
    const colleague = randomUUID();
    await db.user.create({ data: { id: colleague, name: 'Colleague' } });
    expect((await service.alerts(ctx, loc, 'en', colleague))[0]?.read).toBe(false);
    const all = await service.markAlertsRead(ctx, loc, 'en', colleague);
    expect(all.every((a) => a.read)).toBe(true);
  });

  it('a cancelled order no longer alerts', async () => {
    const table = await service.table(ctx, loc, '4');
    const saladLine = table.bySeat[0]!.orders.find((o) => o.dishId === salad)!;
    await service.cancelOrder(ctx, loc, '4', saladLine.id);
    expect(await service.alerts(ctx, loc, 'en', user)).toEqual([]);
    await expect(service.cancelOrder(ctx, loc, '4', saladLine.id)).rejects.toThrow();
  });

  it('another organization sees none of it', async () => {
    const other = { organizationId: otherOrg, locationIds: [otherLoc], userId: user };
    const table = await service.table(other, otherLoc, '4');
    expect(table.bySeat).toEqual([]);
    // Asking for the first location with the other tenant finds nothing: RLS hides it.
    await expect(service.table(other, loc, '4')).rejects.toThrow();
    expect((await service.getMenu(other, loc, 'en')).dishes).toEqual([]);
  });

  it('refuses an ingredient allergy that is not in the organization list', async () => {
    await expect(
      service.saveSeat(
        ctx,
        loc,
        '4',
        2,
        {
          allergies: [{ ingredient: { id: randomUUID(), name: 'Ghost' }, severity: 'SEVERE' }],
          noAllergy: false,
        },
        user,
      ),
    ).rejects.toThrow();
  });

  it('refuses an allergen code the engine cannot match, and keeps a condition as recorded', async () => {
    const seat = (allergen: string) =>
      service.saveSeat(
        ctx,
        loc,
        '4',
        2,
        { allergies: [{ allergen, severity: 'SEVERE' }], noAllergy: false },
        user,
      );
    await expect(seat('KIWI')).rejects.toMatchObject({ response: { code: 'UNKNOWN_ALLERGEN' } });
    const table = await seat('COELIAC');
    expect(table.bySeat.find((s) => s.seat === 2)?.allergies).toEqual([
      { allergen: 'COELIAC', severity: 'SEVERE' },
    ]);
    expect((await service.getMenu(ctx, loc, 'en')).allergyOptions).toEqual({
      quick: null,
      own: [],
    });
    await service.saveSeat(ctx, loc, '4', 2, { allergies: [], noAllergy: false }, user);
  });

  it("judges the plate with the waiter's picks and keeps them on the order", async () => {
    await db.component.update({ where: { id: croutonsId }, data: { omittable: true } });
    await service.saveSeat(
      ctx,
      loc,
      '4',
      2,
      { allergies: [{ allergen: 'GLUTEN', severity: 'ALLERGY' }], noAllergy: false },
      user,
    );
    const choices = [{ componentId: croutonsId, action: 'OMIT' as const }];
    // Safe with the pick, so no note is needed.
    const table = await service.order(ctx, loc, '4', 2, salad, user, undefined, choices);
    const line = table.bySeat.find((s) => s.seat === 2)?.orders[0];
    expect(line).toMatchObject({ outcome: 'ADAPTABLE', choices });
    const mods = await db.plateModification.findMany({ where: { plateId: line!.id } });
    expect(mods).toMatchObject([{ componentId: croutonsId, action: 'OMIT' }]);
    // Alerts judge it with the same pick: a change to make, not a stop.
    const alert = (await service.alerts(ctx, loc, 'en', user)).find((a) => a.id === line!.id);
    expect(alert).toMatchObject({ kind: 'warn', result: { outcome: 'ADAPTABLE' } });
  });

  it('puts every plate on the bill and takes a cancelled one off with a correction', async () => {
    await db.dish.update({ where: { id: soup }, data: { priceCents: 750, vatRate: 9 } });
    await service.order(ctx, loc, '4', 2, soup, user);
    const table = await service.order(ctx, loc, '4', 2, soup, user);
    const seat2 = table.bySeat.find((s) => s.seat === 2)!.orders;
    expect(table.bill?.lines.filter((l) => l.seat === 2 && l.name === 'Soup')).toEqual([
      { dishId: soup, name: 'Soup', quantity: 2, unitCents: 750, seat: 2 },
    ]);
    const after = await service.cancelOrder(
      ctx,
      loc,
      '4',
      seat2.find((o) => o.dishId === soup)!.id,
    );
    expect(after.bill?.lines.filter((l) => l.seat === 2 && l.name === 'Soup')).toEqual([
      { dishId: soup, name: 'Soup', quantity: 1, unitCents: 750, seat: 2 },
    ]);
    // Earlier plates had no price; what is left still adds up per btw rate.
    expect(after.bill?.totalCents).toBe(750);
    expect(after.bill?.vat).toEqual([{ rate: 9, grossCents: 750, vatCents: 62, netCents: 688 }]);
    // Nothing on the bill was changed: the correction is a line of its own, and the journal
    // numbers every step without gaps.
    const lines = await db.billLine.findMany({ where: { locationId: loc } });
    expect(lines.filter((l) => l.quantity < 0).every((l) => l.correctsId && l.reason)).toBe(true);
    const seqs = (
      await db.tillJournal.findMany({ where: { locationId: loc }, orderBy: { seq: 'asc' } })
    ).map((j) => j.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i + 1));
    expect(seqs.length).toBe(lines.length);
  });

  it('rings up a drink without a plate or an allergy check, and corrects it with a reason', async () => {
    const cola = await db.dish.create({
      data: { locationId: loc, name: 'Cola', kind: 'DRINK', priceCents: 350, vatRate: 9 },
    });
    expect((await service.getMenu(ctx, loc, 'en')).drinks).toEqual([
      {
        id: cola.id,
        name: 'Cola',
        category: null,
        priceCents: 350,
        contains: [],
        mayContain: [],
        checked: false,
      },
    ]);
    const plates = await db.plateOrder.count({ where: { locationId: loc } });
    await service.addDrink(ctx, loc, '4', 1, cola.id, user);
    const table = await service.addDrink(ctx, loc, '4', 1, cola.id, user);
    expect(await db.plateOrder.count({ where: { locationId: loc } })).toBe(plates);
    expect(table.bill?.lines.find((l) => l.dishId === cola.id)).toMatchObject({
      quantity: 2,
      seat: 1,
    });

    const after = await service.correctBill(
      ctx,
      loc,
      '4',
      { dishId: cola.id, seat: 1, reason: 'Rung up by mistake' },
      user,
    );
    expect(after.bill?.lines.find((l) => l.dishId === cola.id)).toMatchObject({ quantity: 1 });
    const kinds = (
      await db.tillJournal.findMany({
        where: { locationId: loc },
        orderBy: { seq: 'desc' },
        take: 3,
      })
    ).map((j) => j.kind);
    expect(kinds).toEqual(['CORRECTION', 'LINE', 'LINE']);

    // A dish is not a drink, and a drink is not a dish for the allergen menu.
    await expect(service.addDrink(ctx, loc, '4', 1, soup, user)).rejects.toThrow();
    await expect(service.addDrink(ctx, loc, '4', 3, cola.id, user)).rejects.toThrow();
    await expect(
      service.correctBill(ctx, loc, '4', { dishId: cola.id, seat: 2, reason: 'x' }, user),
    ).rejects.toThrow();
  });

  it('sends drinks from tables to the bar until they are poured', async () => {
    // Two colas were rung up at seat 1 and one taken off: one is left to pour.
    const queue = await service.barQueue(ctx, loc);
    expect(queue).toMatchObject([{ table: '4', seat: 1, name: 'Cola', quantity: 1 }]);
    expect(await service.pour(ctx, loc, queue[0]!.lineId, user)).toEqual([]);
    // A second tap from another tablet changes nothing.
    expect(await service.pour(ctx, loc, queue[0]!.lineId, user)).toEqual([]);
    await expect(service.pour(ctx, loc, randomUUID(), user)).rejects.toThrow();
    const other = { organizationId: otherOrg, locationIds: [otherLoc], userId: user };
    await expect(service.pour(other, otherLoc, queue[0]!.lineId, user)).rejects.toThrow();
  });

  it('takes part payments, closes the bill with a receipt number and frees the table', async () => {
    const before = (await service.table(ctx, loc, '4')).bill!;
    const due = before.totalCents - before.paidCents;
    expect(due).toBeGreaterThan(100);
    await expect(
      service.pay(ctx, loc, '4', { method: 'CARD', amountCents: due + 1, tipCents: 0 }, user),
    ).rejects.toThrow();

    const part = await service.pay(
      ctx,
      loc,
      '4',
      { method: 'CASH', amountCents: 100, tipCents: 0, tenderedCents: 200 },
      user,
    );
    expect(part.bill).toMatchObject({ status: 'OPEN', paidCents: 100, number: null });
    expect(part.table.bill?.paidCents).toBe(100);

    const done = await service.pay(
      ctx,
      loc,
      '4',
      { method: 'CARD', amountCents: due - 100, tipCents: 150 },
      user,
    );
    const last = await db.tillJournal.findFirstOrThrow({
      where: { locationId: loc },
      orderBy: { seq: 'desc' },
    });
    expect(last.kind).toBe('PAYMENT');
    expect(done.bill).toMatchObject({ status: 'PAID', paidCents: due, number: last.seq });
    expect(done.bill.payments).toEqual([
      { method: 'CASH', amountCents: 100, tipCents: 0, tenderedCents: 200 },
      { method: 'CARD', amountCents: due - 100, tipCents: 150, tenderedCents: null },
    ]);
    // The table is free: no visit, no bill, and nothing more to pay.
    expect(done.table).toMatchObject({ visitId: null, bill: null, bySeat: [] });
    await expect(
      service.pay(ctx, loc, '4', { method: 'CARD', amountCents: 1, tipCents: 0 }, user),
    ).rejects.toThrow();
    // A paid payment stays as it was.
    await expect(db.payment.deleteMany({ where: { locationId: loc } })).rejects.toThrow();
  });

  it('sells drinks at the bar, paid at once, with a receipt and no table', async () => {
    const beer = await db.dish.create({
      data: { locationId: loc, name: 'Beer', kind: 'DRINK', priceCents: 450, vatRate: 21 },
    });
    const cola = (await db.dish.findFirstOrThrow({ where: { locationId: loc, name: 'Cola' } })).id;
    const lines = [
      { dishId: beer.id, quantity: 2 },
      { dishId: cola, quantity: 1 },
    ];
    const cash = { method: 'CASH' as const, tipCents: 0, tenderedCents: 2000 };
    // Not the exact total, or not a drink: nothing is written.
    const journalBefore = await db.tillJournal.count({ where: { locationId: loc } });
    await expect(
      service.sellAtBar(ctx, loc, { lines, payment: { ...cash, amountCents: 1200 } }, user),
    ).rejects.toThrow();
    await expect(
      service.sellAtBar(
        ctx,
        loc,
        { lines: [{ dishId: soup, quantity: 1 }], payment: { ...cash, amountCents: 750 } },
        user,
      ),
    ).rejects.toThrow();
    expect(await db.tillJournal.count({ where: { locationId: loc } })).toBe(journalBefore);

    // Sold offline: the device sends it again, twice at once; it is booked once.
    const sale = {
      clientRef: '6f1c2a4e-1d2b-4c3a-9e8f-0a1b2c3d4e5f',
      lines,
      payment: { ...cash, amountCents: 1250 },
    };
    const receipt = await service.sellAtBar(ctx, loc, sale, user);
    const again = await Promise.all([
      service.sellAtBar(ctx, loc, sale, user),
      service.sellAtBar(ctx, loc, sale, user),
    ]);
    expect(again.map((b) => b.id)).toEqual([receipt.id, receipt.id]);
    expect(await db.bill.count({ where: { locationId: loc, label: 'Bar' } })).toBe(1);
    expect(receipt).toMatchObject({ status: 'PAID', totalCents: 1250, paidCents: 1250 });
    expect(receipt.number).toBe(journalBefore + 3);
    expect(receipt.vat.map((v) => v.rate)).toEqual([9, 21]);
    expect(receipt.lines).toContainEqual({
      dishId: beer.id,
      name: 'Beer',
      quantity: 2,
      unitCents: 450,
      seat: null,
    });
    const bill = await db.bill.findUniqueOrThrow({ where: { id: receipt.id } });
    expect(bill).toMatchObject({ label: 'Bar', visitId: null });
  });

  it('closes the day with the cash counted, and starts a new day after it', async () => {
    const day = await service.tillReport(ctx, loc);
    // The table settled earlier and the bar sale; cash was 1,00 at the table and 12,50 at the bar.
    expect(day).toMatchObject({ seqFrom: 1, seqTo: null, bills: 2, expectedCashCents: 1350 });
    expect(day.payments.map((p) => p.method)).toEqual(['CARD', 'CASH']);
    expect(day.tipCents).toBe(150);

    const closed = await service.closeDay(ctx, loc, 1300, user);
    expect(closed).toMatchObject({ countedCashCents: 1300, differenceCents: -50, bills: 2 });
    const entry = await db.tillJournal.findFirstOrThrow({
      where: { locationId: loc },
      orderBy: { seq: 'desc' },
    });
    expect(entry.kind).toBe('CLOSE');
    expect(closed.seqTo).toBe(entry.seq);

    const next = await service.tillReport(ctx, loc);
    expect(next).toMatchObject({ seqFrom: entry.seq + 1, bills: 0, totalCents: 0 });
    expect(await service.tillCloses(ctx, loc)).toEqual([closed]);
    await expect(db.tillClose.deleteMany({ where: { locationId: loc } })).rejects.toThrow();
    // Another restaurant sees none of it.
    const other = { organizationId: otherOrg, locationIds: [otherLoc], userId: user };
    expect(await service.tillCloses(other, otherLoc)).toEqual([]);
  });

  it('exports the auditfile: every paid bill, its lines, btw and payments, and the day close', async () => {
    // A bar sale kept offline a minute ago keeps that moment as its sale time.
    const soldAt = new Date(Date.now() - 60_000);
    soldAt.setMilliseconds(0);
    const cola = (await db.dish.findFirstOrThrow({ where: { locationId: loc, name: 'Cola' } })).id;
    const offline = await service.sellAtBar(
      ctx,
      loc,
      {
        clientRef: '0b6f6b8e-8a7e-4f53-9c2e-2a3b4c5d6e7f',
        soldAt: soldAt.toISOString(),
        lines: [{ dishId: cola, quantity: 1 }],
        payment: { method: 'CARD', amountCents: 350, tipCents: 0 },
      },
      user,
    );
    expect(offline.closedAt).toBe(soldAt.toISOString());

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(
      new Date(),
    );
    const xml = await service.auditfile(ctx, loc, {
      from: today,
      to: today,
      vatNumber: 'NL001234567B01',
    });
    expect(xml).toContain('<auditfile xmlns="http://www.auditfiles.nl/XAA/3.2">');
    expect(xml).toContain('<taxRegIdent>NL001234567B01</taxRegIdent>');
    expect(xml.match(/<cashtransaction>/g)).toHaveLength(3);
    expect(xml).toContain('<eventType>Z</eventType>');
    expect(xml).toContain('<paymentType>CASH</paymentType>');
    expect(xml).toContain('<lineType>CORR</lineType>');
    // Another restaurant's file is empty.
    const other = { organizationId: otherOrg, locationIds: [otherLoc], userId: user };
    const theirs = await service.auditfile(other, otherLoc, {
      from: today,
      to: today,
      vatNumber: '',
    });
    expect(theirs).not.toContain('<cashtransaction>');
    // Checked against the official XSD when it is at hand (XAA_XSD=path/to/XmlAuditfileAfrekensystemen3.2.xsd).
    const xsd = process.env.XAA_XSD;
    if (xsd) {
      const file = join(tmpdir(), `xaa-${process.pid}.xml`);
      writeFileSync(file, xml);
      execFileSync('xmllint', ['--noout', '--schema', xsd, file], { stdio: 'pipe' });
    }
  });

  it('reports revenue per day and per product for the bills paid in a period', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(
      new Date(),
    );
    const r = await service.revenue(ctx, loc, { from: today, to: today });
    // The table, the bar sale and the offline sale.
    expect(r).toMatchObject({ from: today, to: today, unit: 'day', bills: 3 });
    expect(r.periods).toEqual([{ period: today, bills: 3, totalCents: r.totalCents }]);
    expect(r.products).toContainEqual({ name: 'Beer', quantity: 2, totalCents: 900 });
    expect(r.products.reduce((s, p) => s + p.totalCents, 0)).toBe(r.totalCents);
    expect(r.corrections.count).toBeGreaterThan(0);
    // Another restaurant sees none of it.
    const other = { organizationId: otherOrg, locationIds: [otherLoc], userId: user };
    expect(await service.revenue(other, otherLoc, { from: today, to: today })).toMatchObject({
      bills: 0,
      products: [],
    });
  });

  it('refuses a beer for a coeliac guest, and takes a checked gluten-free beer', async () => {
    const drink = (name: string, contains: string[]) =>
      db.dish.create({
        data: {
          locationId: loc,
          name,
          kind: 'DRINK',
          priceCents: 450,
          vatRate: 21,
          contains,
          allergensCheckedAt: new Date(),
        },
      });
    // A table of its own, so the bills of the tests above stay as they are.
    const floor = await db.floor.findFirstOrThrow({ where: { locationId: loc } });
    await db.servicePoint.create({
      data: { locationId: loc, floorId: floor.id, label: '9', seats: 2, qrToken: `q9-${loc}` },
    });
    const allergies = [{ allergen: 'GLUTEN', severity: 'SEVERE' as const }];
    await service.saveSeat(ctx, loc, '9', 1, { allergies, noAllergy: false }, user);
    const beer = await drink('Pils', ['GLUTEN_BARLEY']);
    const gfBeer = await drink('Glutenvrij bier', []);
    await expect(service.addDrink(ctx, loc, '9', 1, beer.id, user)).rejects.toMatchObject({
      response: { code: 'DRINK_NOT_SAFE' },
    });
    const table = await service.addDrink(ctx, loc, '9', 1, gfBeer.id, user);
    expect(table.bill?.lines.some((l) => l.dishId === gfBeer.id && l.seat === 1)).toBe(true);
    await service.addDrink(ctx, loc, '9', 2, beer.id, user);
  });
});
