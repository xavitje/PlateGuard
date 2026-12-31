import { Injectable } from '@nestjs/common';
import {
  localName,
  readAllergyOptions,
  readMenuLayout,
  type MenuLayout,
  type AllergyOptions,
  type MenuCard,
  type MenuResponse,
} from '@plateguard/contracts';
import { loadDishes, publishedCards, type TenantContext } from '@plateguard/db';
import { onDay, serviceDay } from '@plateguard/domain';
import type { ResolvedDish, SearchableIngredient } from '@plateguard/domain';
import { PrismaService } from '../../common/prisma.service.js';
import type { MenuSnapshot } from '../recipes/recipes.repository.js';

export interface CurrentMenu {
  /** Every dish on a published card, each once. */
  dishes: ResolvedDish[];
  cards: MenuCard[];
  /** The published version a dish is judged from. Empty until the location publishes a menu. */
  versionOf: Map<string, string>;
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
      const published = await publishedCards(tx, locationId);
      if (published.length === 0)
        return {
          dishes: await loadDishes(tx, locationId, locale),
          cards: [],
          versionOf: new Map(),
        };
      const dishes = new Map<string, ResolvedDish>();
      const versionOf = new Map<string, string>();
      // Out of its dates a card is off the menu; with every card out, service has no dishes.
      const today = serviceDay(Date.now());
      const cards = published
        .filter((c) => onDay(c, today))
        .map((c) => {
          const list = snapshotDishes(c.snapshot, locale);
          // A dish on two cards is judged from the first card it is on.
          for (const d of list)
            if (!dishes.has(d.id)) {
              dishes.set(d.id, d);
              versionOf.set(d.id, c.versionId);
            }
          return {
            id: c.id,
            name: c.name,
            from: c.fromTime,
            until: c.untilTime,
            dishIds: list.map((d) => d.id),
          };
        });
      return { dishes: [...dishes.values()], cards, versionOf };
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
   * Course, category and price as set now, for grouping the order screen. Not part of the published
   * snapshot: where a dish sits on the screen does not change how it is judged.
   */
  placement(
    ctx: TenantContext,
    dishIds: string[],
  ): Promise<
    Map<
      string,
      {
        course: number;
        category: string | null;
        subcategory: string | null;
        priceCents: number | null;
      }
    >
  > {
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.dish.findMany({
        where: { id: { in: dishIds } },
        select: { id: true, course: true, category: true, subcategory: true, priceCents: true },
      });
      return new Map(rows.map(({ id, ...p }) => [id, p]));
    });
  }

  /** How the owner groups the categories on the order screens; null: the defaults. */
  async layout(ctx: TenantContext, locationId: string): Promise<MenuLayout | null> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const l = await tx.location.findUnique({
        where: { id: locationId },
        select: { menuLayout: true },
      });
      return readMenuLayout(l?.menuLayout);
    });
  }

  /** Drinks for the till, by category and name. */
  drinks(ctx: TenantContext, locationId: string, locale: string): Promise<MenuResponse['drinks']> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.dish.findMany({
        where: { locationId, kind: 'DRINK', deletedAt: null },
        include: { translations: { where: { locale } } },
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      });
      return rows.map((d) => ({
        id: d.id,
        name: d.translations[0]?.name ?? d.name,
        category: d.category,
        priceCents: d.priceCents,
        contains: d.contains,
        mayContain: d.mayContain,
        checked: d.allergensCheckedAt !== null,
      }));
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
