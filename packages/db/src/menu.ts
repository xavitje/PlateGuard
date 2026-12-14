import type { Component, ResolvedDish } from '@plateguard/domain';
import type { Prisma } from '@prisma/client';
import type { TenantTx } from './tenant.js';

/**
 * Reads the recipe tree of a location's dishes as the engine needs it. Components are loaded
 * once and resolved in memory: nesting, substitutes and shared equipment included. Names come
 * in the requested locale when translated.
 */
export async function loadDishes(
  tx: Pick<TenantTx, 'dish' | 'component'>,
  locationId: string,
  locale: string,
  /** Only these dishes, in this order. All of the location's dishes when left out. */
  dishIds?: string[],
): Promise<ResolvedDish[]> {
  const [dishes, components] = await Promise.all([
    tx.dish.findMany({
      where: { locationId, deletedAt: null, ...(dishIds ? { id: { in: dishIds } } : {}) },
      include: {
        components: { orderBy: { sortOrder: 'asc' } },
        translations: { where: { locale } },
      },
      orderBy: [{ course: 'asc' }, { name: 'asc' }],
    }),
    tx.component.findMany({
      include: {
        ingredients: { include: { ingredient: true } },
        equipment: { include: { equipment: true } },
        children: true,
        substitutions: true,
        translations: { where: { locale } },
      },
    }),
  ]);
  const rows = new Map(components.map((c) => [c.id, c]));
  const cache = new Map<string, Component>();

  const resolve = (id: string, path: Set<string>): Component | null => {
    const cached = cache.get(id);
    if (cached) return cached;
    const c = rows.get(id);
    // A cycle in the data is a data error: leave the component out rather than loop.
    if (!c || path.has(id)) return null;
    const next = new Set(path).add(id);
    const resolved: Component = {
      id: c.id,
      name: c.translations[0]?.name ?? c.name,
      omittable: c.omittable,
      premixed: c.premixed,
      suitableForSevere: c.suitableForSevere,
      preparedWith: c.equipment.map((e) => ({
        id: e.equipment.id,
        name: e.equipment.name,
        allergens: e.equipment.allergens,
      })),
      ingredients: c.ingredients.map((ci) => ({
        id: ci.ingredient.id,
        name: (locale === 'nl' && ci.ingredient.nameNl) || ci.ingredient.name,
        contains: ci.ingredient.contains,
        mayContain: ci.ingredient.mayContain,
        verified: ci.ingredient.verifiedAt !== null,
      })),
      components: c.children.flatMap((ch) => resolve(ch.childId, next) ?? []),
      substitutions: c.substitutions.flatMap((s) => {
        const replacement = resolve(s.replacementId, next);
        return replacement ? [{ replacement, suitableForSevere: s.suitableForSevere }] : [];
      }),
    };
    cache.set(id, resolved);
    return resolved;
  };

  if (dishIds) dishes.sort((a, b) => dishIds.indexOf(a.id) - dishIds.indexOf(b.id));
  return dishes.map((d) => ({
    kind: 'dish',
    id: d.id,
    name: d.translations[0]?.name ?? d.name,
    components: d.components.flatMap((dc) => resolve(dc.componentId, new Set()) ?? []),
  }));
}

/** Cards in the order of the day: by opening time (cards without one last), then as added. */
export const MENU_ORDER = [
  { fromTime: { sort: 'asc', nulls: 'last' } },
  { sortOrder: 'asc' },
  { name: 'asc' },
] as const satisfies Prisma.MenuOrderByWithRelationInput[];

export interface PublishedCard {
  id: string;
  name: string;
  fromTime: string | null;
  untilTime: string | null;
  startsOn: string | null;
  endsOn: string | null;
  /** The card's latest published version. */
  versionId: string;
  snapshot: unknown;
}

/** The location's cards that have been published, in their order, each at its latest version. */
export async function publishedCards(
  tx: Pick<TenantTx, 'menu'>,
  locationId: string,
): Promise<PublishedCard[]> {
  const menus = await tx.menu.findMany({
    where: { locationId },
    orderBy: MENU_ORDER,
    include: {
      versions: {
        where: { status: 'PUBLISHED' },
        orderBy: { version: 'desc' },
        take: 1,
        select: { id: true, snapshot: true },
      },
    },
  });
  return menus.flatMap(({ versions: [v], ...m }) =>
    v
      ? [
          {
            id: m.id,
            name: m.name,
            fromTime: m.fromTime,
            untilTime: m.untilTime,
            startsOn: m.startsOn,
            endsOn: m.endsOn,
            versionId: v.id,
            snapshot: v.snapshot,
          },
        ]
      : [],
  );
}
