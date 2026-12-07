import { Injectable } from '@nestjs/common';
import type {
  MonitoringDay,
  MonitoringError,
  PlatformMonitoring,
  UsageArea,
} from '@plateguard/contracts';
import { PrismaService } from '../../common/prisma.service.js';

/** How long use and errors are kept. */
export const KEEP_DAYS = 90;
/**
 * New kinds of browser error accepted per day; more only count up the ones already there.
 * shortcut: anyone can post these, so a flood fills the day's quota, upgrade to a rate limit
 * per IP at the edge (Vercel firewall) if that ever happens.
 */
export const MAX_CLIENT_KINDS = 200;

const DAY = 24 * 60 * 60 * 1000;
const today = (now: Date) => now.toISOString().slice(0, 10);

/** Site use and errors, counted per day. Platform data: the owner connection only. */
@Injectable()
export class MonitoringRepository {
  constructor(private readonly prisma: PrismaService) {}

  async view(area: UsageArea, visit: boolean, now = new Date()): Promise<void> {
    const v = visit ? 1 : 0;
    await this.prisma.system().$executeRaw`
      INSERT INTO usage_day (day, area, views, visits) VALUES (${today(now)}::date, ${area}, 1, ${v})
      ON CONFLICT (day, area) DO UPDATE
        SET views = usage_day.views + 1, visits = usage_day.visits + ${v}`;
  }

  async error(
    e: { source: 'server' | 'client'; area: string; message: string; detail?: string },
    now = new Date(),
  ): Promise<void> {
    const db = this.prisma.system();
    const day = today(now);
    const known = await db.$executeRaw`
      UPDATE error_day SET count = count + 1, last_at = ${now}
      WHERE day = ${day}::date AND source = ${e.source} AND area = ${e.area}
        AND message = ${e.message}`;
    if (known) return;
    // A new kind of error for today: added while the day's quota for its source lasts.
    const quota = e.source === 'client' ? MAX_CLIENT_KINDS : 2_147_483_647;
    await db.$executeRaw`
      INSERT INTO error_day (day, source, area, message, detail, last_at)
      SELECT ${day}::date, ${e.source}, ${e.area}, ${e.message}, ${e.detail ?? null}, ${now}
      WHERE (SELECT count(*) FROM error_day WHERE day = ${day}::date AND source = ${e.source})
        < ${quota}
      ON CONFLICT (day, source, area, message) DO UPDATE
        SET count = error_day.count + 1, last_at = EXCLUDED.last_at`;
  }

  /** The last 30 days for the platform dashboard. Also forgets what is older than KEEP_DAYS. */
  async overview(now = new Date()): Promise<PlatformMonitoring> {
    const db = this.prisma.system();
    const since = today(new Date(now.getTime() - 29 * DAY));
    const forget = today(new Date(now.getTime() - KEEP_DAYS * DAY));
    await db.$executeRaw`DELETE FROM usage_day WHERE day < ${forget}::date`;
    await db.$executeRaw`DELETE FROM error_day WHERE day < ${forget}::date`;
    const [use, errs, areas, errors] = await Promise.all([
      db.$queryRaw<{ day: Date; views: bigint; visits: bigint }[]>`
        SELECT day, sum(views) AS views, sum(visits) AS visits FROM usage_day
        WHERE day >= ${since}::date GROUP BY day`,
      db.$queryRaw<{ day: Date; source: string; n: bigint }[]>`
        SELECT day, source, sum(count) AS n FROM error_day
        WHERE day >= ${since}::date GROUP BY day, source`,
      db.$queryRaw<{ area: string; views: bigint }[]>`
        SELECT area, sum(views) AS views FROM usage_day
        WHERE day >= ${since}::date GROUP BY area ORDER BY 2 DESC, 1`,
      db.$queryRaw<
        {
          source: 'server' | 'client';
          area: string;
          message: string;
          detail: string | null;
          count: bigint;
          last_at: Date;
        }[]
      >`SELECT source, area, message, (array_agg(detail ORDER BY day DESC))[1] AS detail,
          sum(count) AS count, max(last_at) AS last_at
        FROM error_day WHERE day >= ${since}::date
        GROUP BY source, area, message ORDER BY max(last_at) DESC LIMIT 50`,
    ]);
    const days = new Map<string, MonitoringDay>();
    for (let i = 29; i >= 0; i--) {
      const day = today(new Date(now.getTime() - i * DAY));
      days.set(day, { day, views: 0, visits: 0, serverErrors: 0, clientErrors: 0 });
    }
    for (const u of use) {
      const d = days.get(today(u.day));
      if (d) Object.assign(d, { views: Number(u.views), visits: Number(u.visits) });
    }
    for (const e of errs) {
      const d = days.get(today(e.day));
      if (d) d[e.source === 'server' ? 'serverErrors' : 'clientErrors'] = Number(e.n);
    }
    return {
      days: [...days.values()],
      areas: areas.map((a) => ({ area: a.area, views: Number(a.views) })),
      errors: errors.map((e): MonitoringError => ({
        source: e.source,
        area: e.area,
        message: e.message,
        detail: e.detail,
        count: Number(e.count),
        lastAt: e.last_at.toISOString(),
      })),
    };
  }
}
