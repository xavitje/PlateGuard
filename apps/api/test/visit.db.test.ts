/**
 * Looking back at a visit, and the 24 hour anonymization, against a migrated database: the day's
 * visits, one visit with seats, plates as judged then, override and timeline; after 24 hours the
 * allergies and free texts are gone (also from the audit trail and the engine input) unless an
 * incident froze the visit. Skipped without DATABASE_URL.
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/prisma.service.js';
import { AnonymizeController } from '../src/modules/incident/anonymize.controller.js';
import type { LocationsService } from '../src/modules/setup/locations.service.js';
import { IncidentRepository } from '../src/modules/incident/incident.repository.js';
import { IncidentService } from '../src/modules/incident/incident.service.js';
import { startOfDay, VisitRepository } from '../src/modules/incident/visit.repository.js';
import { KitchenService } from '../src/modules/kitchen/kitchen.service.js';
import { MenuRepository } from '../src/modules/service/menu.repository.js';
import { ServiceRepository } from '../src/modules/service/service.repository.js';
import { ServiceService } from '../src/modules/service/service.service.js';

const hasDb = !!process.env.DATABASE_URL;

describe('startOfDay', () => {
  it('is midnight in Amsterdam, in winter and in summer', () => {
    expect(startOfDay('2026-12-09').toISOString()).toBe('2026-12-08T23:00:00.000Z');
    expect(startOfDay('2026-07-01').toISOString()).toBe('2026-06-30T22:00:00.000Z');
    expect(startOfDay('2026-03-29').toISOString()).toBe('2026-03-28T23:00:00.000Z');
  });
});

describe.skipIf(!hasDb)('visit history and anonymization', () => {
  const prisma = new PrismaService();
  const db = prisma.system();
  const repo = new ServiceRepository(prisma);
  const menu = new MenuRepository(prisma);
  const service = new ServiceService(repo, menu);
  const kitchen = new KitchenService(repo, menu);
  const incidents = new IncidentService(
    new IncidentRepository(prisma),
    new VisitRepository(prisma),
  );
  const org = randomUUID();
  const loc: string = randomUUID();
  const waiter: string = randomUUID();
  const manager: string = randomUUID();
  const ctx = { organizationId: org, locationIds: [loc], userId: waiter };
  const mgr = { ...ctx, userId: manager };
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(
    new Date(),
  );
  let visitId = '';

  beforeAll(async () => {
    await db.user.create({ data: { id: waiter, name: 'Wendy' } });
    await db.user.create({ data: { id: manager, name: 'Mo' } });
    await db.organization.create({ data: { id: org, name: 'Test', plan: 'test' } });
    await db.location.create({
      data: { id: loc, organizationId: org, name: 'Bistro', slug: `visit-${loc}` },
    });
    await db.roleAssignment.createMany({
      data: [
        { userId: waiter, organizationId: org, locationId: loc, role: 'WAITER' },
        { userId: manager, organizationId: org, locationId: loc, role: 'MANAGER' },
      ],
    });
    await db.servicePoint.createMany({
      data: [
        { locationId: loc, label: '5', seats: 2, qrToken: `visit5-${loc}` },
        { locationId: loc, label: '6', seats: 2, qrToken: `visit6-${loc}` },
      ],
    });
    const verified = { verifiedAt: new Date(), verifiedSource: 'test' };
    const bread = await db.ingredient.create({
      data: { organizationId: org, name: 'Bread', contains: ['GLUTEN_WHEAT'], ...verified },
    });
    const crust = await db.component.create({ data: { organizationId: org, name: 'Crust' } });
    await db.componentIngredient.create({
      data: { organizationId: org, componentId: crust.id, ingredientId: bread.id },
    });
    const pie = await db.dish.create({ data: { locationId: loc, name: 'Pie', course: 2 } });
    await db.dishComponent.create({
      data: { locationId: loc, dishId: pie.id, componentId: crust.id },
    });

    // Table 5: an intolerance, ordered anyway with a note, approved by the manager.
    await service.saveSeat(
      ctx,
      loc,
      '5',
      1,
      { allergies: [{ allergen: 'GLUTEN', severity: 'INTOLERANCE' }], noAllergy: false },
      waiter,
    );
    await service.order(ctx, loc, '5', 1, pie.id, waiter, 'Guest says a little is fine');
    const [ticket] = (await kitchen.tickets(ctx, loc, 'en')).queue;
    await kitchen.override(
      mgr,
      loc,
      ticket!.plateId,
      { reason: 'Guest confirmed mild intolerance', guestConsent: true },
      'en',
    );
    // Table 6: same allergy, an incident reported: the visit is frozen.
    await service.saveSeat(
      ctx,
      loc,
      '6',
      1,
      { allergies: [{ allergen: 'GLUTEN', severity: 'ALLERGY' }], noAllergy: false },
      waiter,
    );
    await incidents.report(
      ctx,
      loc,
      '6',
      { seat: 1, kind: 'NEAR_MISS', severity: 'LOW', description: 'Almost served the pie' },
      waiter,
    );
  });

  afterAll(() => prisma.onModuleDestroy());

  it("lists the day's visits", async () => {
    const { visits } = await incidents.visits(mgr, loc, today);
    expect(visits.map((v) => [v.table, v.guests, v.plates, v.incidents, v.anonymized])).toEqual([
      ['5', 1, 1, 0, false],
      ['6', 1, 0, 1, false],
    ]);
    visitId = visits[0]!.id;
    expect((await incidents.visits(mgr, loc, '2020-01-01')).visits).toEqual([]);
  });

  it('shows a visit: allergies, the plate as judged then, override and timeline', async () => {
    const v = await incidents.visit(mgr, loc, visitId);
    const [seat] = v.seats;
    expect(seat!.allergies).toEqual([{ label: 'GLUTEN', severity: 'INTOLERANCE' }]);
    expect(seat!.events[0]).toMatchObject({
      type: 'guest.allergies_recorded',
      by: 'Wendy',
      allergies: [{ label: 'GLUTEN', severity: 'INTOLERANCE' }],
    });
    const [plate] = seat!.plates;
    expect(plate).toMatchObject({
      dishName: 'Pie',
      outcome: 'DO_NOT_SERVE',
      waiterNote: 'Guest says a little is fine',
      override: { by: 'Mo', reason: 'Guest confirmed mild intolerance', guestConsent: true },
    });
    expect(plate!.allergens).toContainEqual({ code: 'GLUTEN', mark: 'CONTAINS' });
    expect(plate!.events.map((e) => e.type)).toEqual(
      expect.arrayContaining(['order.created', 'plate.overridden']),
    );
  });

  it('forgets allergies and free texts 24 hours after the visit, unless frozen', async () => {
    const old = new Date(Date.now() - 2 * 24 * 3600_000);
    await db.visit.updateMany({
      where: { locationId: loc },
      data: { openedAt: old, closedAt: old },
    });
    const v = await incidents.visit(mgr, loc, visitId);
    expect(v.anonymized).toBe(true);
    const [seat] = v.seats;
    expect(seat!.allergies).toEqual([]);
    expect(seat!.events[0]!.allergies).toBeUndefined();
    const [plate] = seat!.plates;
    expect(plate).toMatchObject({ dishName: 'Pie', outcome: 'DO_NOT_SERVE', waiterNote: null });
    expect(plate!.override).toMatchObject({ by: 'Mo', reason: '', guestConsent: true });
    // The dish as judged then stays; the guest part of the engine input is gone.
    expect(plate!.allergens).toContainEqual({ code: 'GLUTEN', mark: 'CONTAINS' });
    const a = await db.assessment.findUniqueOrThrow({ where: { plateId: plate!.id } });
    expect(a.input).not.toHaveProperty('guest');
    expect(a.reasons).toEqual([]);
    expect(plate!.events.every((e) => !e.text)).toBe(true);

    const frozen = await db.visit.findFirstOrThrow({
      where: { locationId: loc, anonymizeFrozen: true },
      include: { guests: { include: { allergies: true } } },
    });
    expect(frozen.anonymizedAt).toBeNull();
    expect(frozen.guests[0]!.allergies).toHaveLength(1);
  });

  it('the audit trail stays append-only outside the anonymization', async () => {
    await expect(
      db.$executeRaw`UPDATE audit_event SET payload = '{}' WHERE organization_id = ${org}::uuid`,
    ).rejects.toThrow(/append-only/);
    await expect(
      db.$executeRaw`DELETE FROM assessment WHERE location_id = ${loc}::uuid`,
    ).rejects.toThrow(/append-only/);
  });

  it('the cron route needs the secret', async () => {
    const cron = new AnonymizeController(incidents, {
      purgeClosed: async () => 0,
    } as unknown as LocationsService);
    const before = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    await expect(cron.anonymize('Bearer ')).rejects.toThrow();
    process.env.CRON_SECRET = 'test-secret-value';
    await expect(cron.anonymize('Bearer wrong')).rejects.toThrow();
    await expect(cron.anonymize('Bearer test-secret-value')).resolves.toMatchObject({
      visits: expect.any(Number),
    });
    process.env.CRON_SECRET = before;
    if (before === undefined) delete process.env.CRON_SECRET;
  });
});
