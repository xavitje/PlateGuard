/**
 * Site use and errors against a migrated database: counted per day, a flood of new browser
 * errors capped, old days forgotten. Skipped without DATABASE_URL.
 */
import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/prisma.service.js';
import {
  KEEP_DAYS,
  MAX_CLIENT_KINDS,
  MonitoringRepository,
} from '../src/modules/monitoring/monitoring.repository.js';

describe.skipIf(!process.env.DATABASE_URL)('monitoring', () => {
  const prisma = new PrismaService();
  const repo = new MonitoringRepository(prisma);
  // A day far ahead, so this test has its days to itself.
  const now = new Date('2099-03-31T12:00:00Z');
  const clean = async () => {
    await prisma.system().$executeRaw`DELETE FROM usage_day WHERE day >= '2098-01-01'`;
    await prisma.system().$executeRaw`DELETE FROM error_day WHERE day >= '2098-01-01'`;
  };
  beforeAll(clean);
  afterAll(async () => {
    await clean();
    await prisma.onModuleDestroy();
  });

  it('counts views, visits and errors per day and area', async () => {
    await repo.view('kitchen', true, now);
    await repo.view('kitchen', false, now);
    await repo.view('tables', true, now);
    await repo.error({ source: 'server', area: 'GET /api/x', message: 'Error: boom' }, now);
    await repo.error({ source: 'server', area: 'GET /api/x', message: 'Error: boom' }, now);
    await repo.error({ source: 'client', area: 'kitchen', message: 'TypeError: y' }, now);

    const o = await repo.overview(now);
    expect(o.days).toHaveLength(30);
    expect(o.days.at(-1)).toEqual({
      day: '2099-03-31',
      views: 3,
      visits: 2,
      serverErrors: 2,
      clientErrors: 1,
    });
    expect(o.areas).toEqual([
      { area: 'kitchen', views: 2 },
      { area: 'tables', views: 1 },
    ]);
    expect(o.errors.map((e) => [e.source, e.message, e.count])).toEqual(
      expect.arrayContaining([
        ['server', 'Error: boom', 2],
        ['client', 'TypeError: y', 1],
      ]),
    );
  });

  it('caps new kinds of browser error per day, but keeps counting known ones', async () => {
    const day = new Date('2099-03-30T12:00:00Z');
    for (let i = 0; i < MAX_CLIENT_KINDS + 5; i++)
      await repo.error({ source: 'client', area: 'other', message: `e${i}` }, day);
    await repo.error({ source: 'client', area: 'other', message: 'e0' }, day);
    const rows = await prisma.system().errorDay.findMany({
      where: { day: new Date('2099-03-30'), source: 'client' },
    });
    expect(rows).toHaveLength(MAX_CLIENT_KINDS);
    expect(rows.find((r) => r.message === 'e0')?.count).toBe(2);
  });

  it(`forgets days older than ${KEEP_DAYS}`, async () => {
    await repo.view('landing', true, new Date('2098-12-01T12:00:00Z'));
    await repo.overview(now);
    expect(await prisma.system().usageDay.count({ where: { day: new Date('2098-12-01') } })).toBe(
      0,
    );
  });
});
