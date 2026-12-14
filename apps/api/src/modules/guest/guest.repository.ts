import { Injectable } from '@nestjs/common';
import type { MenuCard } from '@plateguard/contracts';
import { publishedCards } from '@plateguard/db';
import { onDay, serviceDay } from '@plateguard/domain';
import type { ResolvedDish } from '@plateguard/domain';
import { PrismaService } from '../../common/prisma.service.js';
import type { MenuSnapshot } from '../recipes/recipes.repository.js';

export interface PublishedMenu {
  location: { name: string };
  /** Null until the location publishes a menu. */
  dishes: (ResolvedDish & { course: number })[] | null;
  cards: MenuCard[];
}

/**
 * The public menu has no signed-in user: the location is found by its slug, then the latest
 * published version is read inside that location's tenant, like any other read.
 */
@Injectable()
export class GuestRepository {
  constructor(private readonly prisma: PrismaService) {}

  async published(slug: string, locale: string): Promise<PublishedMenu | null> {
    const location = await this.prisma.system().location.findFirst({
      where: { slug, organization: { closedAt: null } },
      select: { id: true, organizationId: true, name: true },
    });
    if (!location) return null;
    const ctx = { organizationId: location.organizationId, locationIds: [location.id] };
    return this.prisma.forTenant(ctx, async (tx) => {
      const published = await publishedCards(tx, location.id);
      if (published.length === 0)
        return { location: { name: location.name }, dishes: null, cards: [] };
      const today = serviceDay(Date.now());
      const cards = published.filter((c) => onDay(c, today));
      const byId = new Map<string, ResolvedDish>();
      const lists = cards.map((c) => {
        const snapshot = c.snapshot as unknown as MenuSnapshot;
        const list = snapshot.dishes[locale as 'en' | 'nl'] ?? snapshot.dishes.en;
        for (const d of list) if (!byId.has(d.id)) byId.set(d.id, d);
        return list.map((d) => d.id);
      });
      const dishes = [...byId.values()];
      const courses = new Map(
        (
          await tx.dish.findMany({
            where: { id: { in: dishes.map((d) => d.id) } },
            select: { id: true, course: true },
          })
        ).map((d) => [d.id, d.course]),
      );
      return {
        location: { name: location.name },
        dishes: dishes.map((d) => ({ ...d, course: courses.get(d.id) ?? 1 })),
        cards: cards.map((c, i) => ({
          id: c.id,
          name: c.name,
          from: c.fromTime,
          until: c.untilTime,
          dishIds: lists[i]!,
        })),
      };
    });
  }
}
