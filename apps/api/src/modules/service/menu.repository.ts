import { Injectable } from '@nestjs/common';
import { localName, readAllergyOptions, type AllergyOptions } from '@plateguard/contracts';
import { loadDishes, type TenantContext } from '@plateguard/db';
import type { ResolvedDish, SearchableIngredient } from '@plateguard/domain';
import { PrismaService } from '../../common/prisma.service.js';
import type { MenuSnapshot } from '../recipes/recipes.repository.js';

export interface CurrentMenu {
  /** The published version service works from. Null until the location publishes a menu. */
  versionId: string | null;
  dishes: ResolvedDish[];
}

const snapshotDishes = (snapshot: unknown, locale: string): ResolvedDish[] => {
  const s = snapshot as MenuSnapshot | null;
  return s?.dishes[locale as 'en' | 'nl'] ?? s?.dishes.en ?? [];
};

/**
 * The menu as service sees it: the latest published version, frozen when it was published, so
 * recipe edits reach the floor only by publishing. A location that never published a menu
 * works from its live recipes.
 */
@Injectable()
export class MenuRepository {
  constructor(private readonly prisma: PrismaService) {}

  current(ctx: TenantContext, locationId: string, locale: string): Promise<CurrentMenu> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const published = await tx.menuVersion.findFirst({
        where: { locationId, status: 'PUBLISHED' },
        orderBy: { publishedAt: 'desc' },
      });
      if (published)
        return { versionId: published.id, dishes: snapshotDishes(published.snapshot, locale) };
      return { versionId: null, dishes: await loadDishes(tx, locationId, locale) };
    });
  }

  async dishes(ctx: TenantContext, locationId: string, locale: string): Promise<ResolvedDish[]> {
    return (await this.current(ctx, locationId, locale)).dishes;
  }

  /** The dishes of earlier versions, for judging orders with the recipe they were ordered from. */
  versions(
    ctx: TenantContext,
    versionIds: string[],
    locale: string,
  ): Promise<Map<string, ResolvedDish[]>> {
    if (versionIds.length === 0) return Promise.resolve(new Map());
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.menuVersion.findMany({
        where: { id: { in: [...new Set(versionIds)] } },
        select: { id: true, snapshot: true },
      });
      return new Map(rows.map((r) => [r.id, snapshotDishes(r.snapshot, locale)]));
    });
  }

  /**
   * Course and category as set now, for grouping the order screen. Not part of the published
   * snapshot: where a dish sits on the screen does not change how it is judged.
   */
  placement(
    ctx: TenantContext,
    dishIds: string[],
  ): Promise<Map<string, { course: number; category: string | null; subcategory: string | null }>> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.dish.findMany({
        where: { id: { in: dishIds } },
        select: { id: true, course: true, category: true, subcategory: true },
      });
      return new Map(rows.map(({ id, ...p }) => [id, p]));
    });
  }

  /** Named in the user's language, findable by the name in the other one too. */
  ingredients(ctx: TenantContext, locale: string): Promise<SearchableIngredient[]> {
    return this.prisma.forTenant(ctx, async (tx) =>
      (
        await tx.ingredient.findMany({
          select: { id: true, name: true, nameNl: true, synonyms: true },
          orderBy: { name: 'asc' },
        })
      ).map((i) => ({
        id: i.id,
        name: localName(i, locale),
        synonyms: [...i.synonyms, i.name, ...(i.nameNl ? [i.nameNl] : [])],
      })),
    );
  }

  /** The location's quick picks and own additions to the waiters' allergy list. */
  allergyOptions(ctx: TenantContext, locationId: string): Promise<AllergyOptions> {
    return this.prisma.forTenant(ctx, async (tx) => {
      // Another organization's location is invisible here: it gets the defaults, like an empty menu.
      const l = await tx.location.findUnique({
        where: { id: locationId },
        select: { allergyOptions: true },
      });
      return readAllergyOptions(l?.allergyOptions);
    });
  }
}
