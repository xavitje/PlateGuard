import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/prisma.service.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { AuthService, MAX_PIN_TRIES } from '../src/modules/auth/auth.service.js';
import { issuePlatformToken, issueToken, readToken } from '../src/modules/auth/token.js';
import { SessionGuard } from '../src/modules/auth/session.guard.js';
import { PlatformGuard } from '../src/modules/platform/platform.guard.js';
import { lastWeeks, PlatformRepository } from '../src/modules/platform/platform.repository.js';
import { OPEN_SECONDS, RestaurantsService } from '../src/modules/platform/restaurants.service.js';
import { PlatformService } from '../src/modules/platform/platform.service.js';
import { newTotpSecret, totpCode, totpStep } from '../src/modules/platform/totp.js';
import { ClosureRepository } from '../src/modules/setup/closure.repository.js';
import { StaffRepository } from '../src/modules/setup/staff.repository.js';

process.env.JWT_SECRET ??= 'test-secret-at-least-16';

describe('platform guard', () => {
  const admin = { id: randomUUID(), email: 'rafi@example.com' };
  const repo = { findById: async (id: string) => (id === admin.id ? admin : null) };
  const guard = new PlatformGuard(repo as unknown as PlatformRepository);
  const ctx = (authorization?: string) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
    }) as unknown as ExecutionContext;

  it('lets a platform token in, and refuses a restaurant shift token or none', async () => {
    await expect(
      guard.canActivate(ctx(`Bearer ${issuePlatformToken(admin.id).token}`)),
    ).resolves.toBe(true);
    const shift = issueToken({ sub: admin.id, loc: randomUUID() }).token;
    await expect(guard.canActivate(ctx(`Bearer ${shift}`))).rejects.toMatchObject({
      status: 401,
    });
    await expect(guard.canActivate(ctx())).rejects.toMatchObject({ status: 401 });
    await expect(
      guard.canActivate(ctx(`Bearer ${issuePlatformToken(randomUUID()).token}`)),
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe('weeks in the stats', () => {
  it('are the last Mondays, this week last', () => {
    // Wednesday 26 November 2026.
    expect(lastWeeks(new Date(Date.UTC(2026, 10, 26, 22)), 3)).toEqual([
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
    ]);
    expect(lastWeeks(new Date(Date.UTC(2026, 10, 23)), 1)).toEqual(['2026-11-23']);
    expect(lastWeeks(new Date(Date.UTC(2026, 10, 29, 23)), 1)).toEqual(['2026-11-23']);
  });
});

describe.skipIf(!process.env.DATABASE_URL)('restaurants on request', () => {
  const prisma = new PrismaService();
  const authRepo = new AuthRepository(prisma);
  const auth = new AuthService(authRepo);
  const platformRepo = new PlatformRepository(prisma);
  const closure = new ClosureRepository(prisma);
  const platform = new RestaurantsService(
    platformRepo,
    authRepo,
    new StaffRepository(prisma),
    auth,
    closure,
    new PlatformService(platformRepo),
  );
  const tag = randomUUID().slice(0, 8);
  const admin = 'rafi@example.com';
  afterAll(() => prisma.onModuleDestroy());

  it('makes a restaurant, sets its plan, adds people and resets a PIN, all audited', async () => {
    const list = await platform.create(admin, {
      restaurant: `Trattoria ${tag}`,
      name: 'Gina',
      email: `gina-${tag}@example.com`,
      pin: '2468',
      plan: 'kitchen',
    });
    const made = list.find((r) => r.name === `Trattoria ${tag}`)!;
    expect(made).toMatchObject({ plan: 'kitchen', ownerEmail: `gina-${tag}@example.com` });
    const loc = made.locations[0]!;
    expect(loc).toMatchObject({ slug: `trattoria-${tag}`, staff: 1 });
    // The owner signs in there with first name and PIN, like after the free start.
    const owner = await auth.loginWithPin({ locationId: loc.id, name: 'Gina', pin: '2468' });
    expect(owner.me.locations[0]?.permissions).toContain('menu.publish');

    const free = await platform.setPlan(admin, made.id, 'free');
    expect(free.find((r) => r.id === made.id)?.plan).toBe('free');

    const staff = await platform.addStaff(admin, loc.id, {
      name: 'Luca',
      roles: ['WAITER'],
      pin: '1357',
    });
    const luca = staff.find((m) => m.name === 'Luca')!;
    expect(luca).toMatchObject({ roles: ['WAITER'], hasPin: true });
    await expect(
      platform.addStaff(admin, loc.id, { name: 'luca', roles: ['COOK'], pin: '1357' }),
    ).rejects.toMatchObject({ status: 409, response: { code: 'PIN_TAKEN' } });

    for (let i = 0; i < MAX_PIN_TRIES; i++)
      await auth.loginWithPin({ locationId: loc.id, name: 'Luca', pin: '0000' }).catch(() => {});
    expect((await platform.staffOf(loc.id)).find((m) => m.id === luca.id)?.locked).toBe(true);
    const unlocked = await platform.setPin(admin, loc.id, luca.id, '8642');
    expect(unlocked.find((m) => m.id === luca.id)?.locked).toBe(false);
    await expect(
      auth.loginWithPin({ locationId: loc.id, name: 'Luca', pin: '8642' }),
    ).resolves.toBeTruthy();

    const events = await prisma.system().auditEvent.findMany({
      where: { organizationId: made.id },
      orderBy: { id: 'asc' },
    });
    expect(events.map((e) => e.type)).toEqual([
      'platform.restaurant.created',
      'platform.plan.changed',
      'platform.staff.added',
      'platform.pin.reset',
    ]);
    expect(
      events.every((e) => (e.payload as { platformAdmin?: string }).platformAdmin === admin),
    ).toBe(true);
  });

  it('counts across the app: restaurants, plans and sign-ups this week', async () => {
    const before = await platform.stats();
    await platform.create(admin, {
      restaurant: `Stats ${tag}`,
      name: 'Noor',
      email: `noor-${tag}@example.com`,
      pin: '1593',
      plan: 'full',
    });
    const after = await platform.stats();
    // App-wide counts: other test files create restaurants at the same time, so at least one more.
    expect(after.restaurants).toBeGreaterThanOrEqual(before.restaurants + 1);
    expect(after.locations).toBeGreaterThanOrEqual(before.locations + 1);
    expect(after.byPlan.full).toBeGreaterThanOrEqual((before.byPlan.full ?? 0) + 1);
    expect(after.weeks).toHaveLength(8);
    expect(after.weeks.at(-1)!.signups).toBeGreaterThanOrEqual(before.weeks.at(-1)!.signups + 1);
    expect(after.weeks.at(-1)!.week).toBe(lastWeeks(new Date(), 1)[0]);
    const row = (await platform.list()).find((r) => r.name === `Stats ${tag}`);
    expect(row).toMatchObject({ plates30: 0, lastActivity: null });
  });

  it('opens a restaurant as its owner, for that admin, that restaurant and a while only', async () => {
    const admin = await prisma.system().platformAdmin.create({
      data: { email: `open-${tag}@example.com`, passwordHash: 'x', totpSecret: 'x' },
    });
    const [here, there] = await Promise.all(
      ['Open', 'Other'].map((n, i) =>
        platform.create(admin.email, {
          restaurant: `${n} ${tag}`,
          name: 'Kim',
          email: `kim${i}-${tag}@example.com`,
          pin: '4711',
          plan: 'free',
        }),
      ),
    ).then((lists) =>
      ['Open', 'Other'].map(
        (n) => lists.flat().find((r) => r.name === `${n} ${tag}`)!.locations[0]!.id,
      ),
    );
    const before = Date.now();
    const res = await platform.open(admin, here!);
    const claims = readToken(res.token)!;
    expect(claims).toMatchObject({ loc: here, adm: admin.id });
    expect(claims.exp * 1000).toBeLessThanOrEqual(before + OPEN_SECONDS * 1000 + 1000);
    expect(res.me).toMatchObject({ platformAdmin: admin.email, user: { name: 'PlateGuard' } });
    expect(res.me.locations.map((l) => l.id)).toEqual([here]);
    expect(res.me.locations[0]!.permissions).toContain('staff.manage.owners');
    // The stand-in is no member: it is not in the staff list and has no PIN.
    expect((await platform.staffOf(here!)).some((m) => m.id === claims.sub)).toBe(false);

    const guard = new SessionGuard(authRepo);
    const call = (locationId: string) => {
      const req = {
        headers: { authorization: `Bearer ${res.token}` },
        params: { locationId },
      } as Record<string, unknown>;
      const ctx = {
        switchToHttp: () => ({ getRequest: () => req }),
      } as unknown as ExecutionContext;
      return guard.canActivate(ctx).then(() => req);
    };
    const req = await call(here!);
    expect(req).toMatchObject({ platformAdmin: admin.email, tenant: { locationIds: [here] } });
    await expect(call(there!)).rejects.toMatchObject({ status: 403 });

    const events = await prisma.system().auditEvent.findMany({
      where: { locationId: here, type: 'platform.restaurant.opened' },
    });
    expect(events).toHaveLength(1);
    // A removed admin's open restaurant closes at once.
    await prisma.system().platformAdmin.delete({ where: { id: admin.id } });
    await expect(call(here!)).rejects.toMatchObject({ status: 401 });
  });

  it('removes a restaurant with its name and a fresh code, can undo it, and wipes people later', async () => {
    const secret = newTotpSecret();
    const admin = await prisma.system().platformAdmin.create({
      data: { email: `close-${tag}@example.com`, passwordHash: 'x', totpSecret: secret },
    });
    const made = (
      await platform.create(admin.email, {
        restaurant: `Gesloten ${tag}`,
        name: 'Sam',
        email: `sam-${tag}@example.com`,
        pin: '9753',
        plan: 'free',
      })
    ).find((r) => r.name === `Gesloten ${tag}`)!;
    const loc = made.locations[0]!;
    const code = (offset = 0) => totpCode(secret, totpStep(Date.now()) + offset);

    await expect(
      platform.close(admin, made.id, { name: 'Iets anders', code: code() }),
    ).rejects.toMatchObject({ response: { code: 'NAME_MISMATCH' } });
    await expect(
      platform.close(admin, made.id, { name: made.name, code: '000000' }),
    ).rejects.toMatchObject({ status: 403, response: { code: 'CODE_INVALID' } });
    const closed = await platform.close(admin, made.id, {
      name: ` gesloten ${tag.toUpperCase()} `.toLowerCase(),
      code: code(),
    });
    expect(closed.find((r) => r.id === made.id)?.closedAt).toBeTruthy();
    // The code is spent: the same one can't be used twice.
    await expect(
      platform.close(admin, made.id, { name: made.name, code: code() }),
    ).rejects.toMatchObject({ status: 404 });
    // Closed: no PIN sign-in, no sign-in page, no opening by the platform.
    await expect(
      auth.loginWithPin({ locationId: loc.id, name: 'Sam', pin: '9753' }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(auth.signInLocation(loc.slug)).rejects.toMatchObject({ status: 404 });
    await expect(platform.open(admin, loc.id)).rejects.toMatchObject({ status: 404 });

    await platform.reopen(admin.email, made.id);
    await expect(
      auth.loginWithPin({ locationId: loc.id, name: 'Sam', pin: '9753' }),
    ).resolves.toBeTruthy();

    // Closed long enough ago: the purge wipes the people, the restaurant row and history stay.
    await closure.close(made.id, new Date(Date.now() - 31 * 24 * 60 * 60 * 1000));
    expect(await closure.purge()).toBeGreaterThanOrEqual(1);
    const org = await prisma.system().organization.findUniqueOrThrow({ where: { id: made.id } });
    expect(org.purgedAt).toBeTruthy();
    expect(await prisma.system().staffPin.count({ where: { locationId: loc.id } })).toBe(0);
    expect(await prisma.system().user.count({ where: { email: `sam-${tag}@example.com` } })).toBe(
      0,
    );
    await expect(platform.reopen(admin.email, made.id)).rejects.toMatchObject({ status: 409 });
    const events = await prisma.system().auditEvent.findMany({
      where: { organizationId: made.id, type: { startsWith: 'platform.restaurant.' } },
    });
    expect(events.map((e) => e.type).sort()).toEqual([
      'platform.restaurant.closed',
      'platform.restaurant.created',
      'platform.restaurant.reopened',
    ]);
  });

  it('refuses an unknown restaurant, location or person', async () => {
    await expect(platform.setPlan(admin, randomUUID(), 'kitchen')).rejects.toMatchObject({
      status: 404,
    });
    await expect(platform.staffOf(randomUUID())).rejects.toMatchObject({ status: 404 });
    const someLocation = (await platform.list())[0]?.locations[0];
    if (someLocation)
      await expect(
        platform.setPin(admin, someLocation.id, randomUUID(), '1234'),
      ).rejects.toMatchObject({ status: 404 });
  });
});
