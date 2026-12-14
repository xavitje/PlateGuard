import type { Component, Ingredient, ResolvedDish } from '@plateguard/domain';
import type { Ingredient as IngredientRow, Prisma } from '@prisma/client';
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
        ingredients: {
          include: {
            ingredient: { include: { alternatives: { include: { replacement: true } } } },
          },
        },
        equipment: { include: { equipment: true } },
        children: true,
        substitutions: true,
        translations: { where: { locale } },
      },
    }),
  ]);
  const rows = new Map(components.map((c) => [c.id, c]));
  const ingredient = (i: IngredientRow): Ingredient => ({
    id: i.id,
    name: (locale === 'nl' && i.nameNl) || i.name,
    contains: i.contains,
    mayContain: i.mayContain,
    verified: i.verifiedAt !== null,
  });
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
      ingredients: c.ingredients.map((ci) => ingredient(ci.ingredient)),
      components: c.children.flatMap((ch) => resolve(ch.childId, next) ?? []),
      substitutions: c.substitutions.flatMap((s) => {
        const replacement = resolve(s.replacementId, next);
        return replacement ? [{ replacement, suitableForSevere: s.suitableForSevere }] : [];
      }),
    };
    const swaps = c.ingredients.flatMap((ci) =>
      ci.ingredient.alternatives.map((a) => ({
        ingredientId: ci.ingredient.id,
        replacement: ingredient(a.replacement),
        suitableForSevere: a.suitableForSevere,
      })),
    );
    // Only when there are any: the engine's input hash of older plates stays the same.
    if (swaps.length > 0) resolved.ingredientSwaps = swaps;
    cache.set(id, resolved);
    return resolved;
  };

  if (dishIds) dishes.sort((a, b) => dishIds.indexOf(a.id) - dishIds.indexOf(b.id));
  return dishes.map((d) => ({
    kind: 'dish',
    id: d.id,
    name: d.translations[0]?.name ?? d.name,
    components: d.components.flatMap((dc) => {
      const c = resolve(dc.componentId, new Set());
      return c ? [withoutSwaps(c, new Set(d.swapsOff))] : [];
    }),
  }));
}

/** The dish turned these ingredients' alternatives off. Copies only what changes: components are shared. */
function withoutSwaps(c: Component, off: Set<string>): Component {
  if (off.size === 0) return c;
  const { ingredientSwaps, ...rest } = c;
  const swaps = ingredientSwaps?.filter((s) => !off.has(s.ingredientId)) ?? [];
  return {
    ...rest,
    ...(swaps.length > 0 ? { ingredientSwaps: swaps } : {}),
    components: c.components.map((sub) => withoutSwaps(sub, off)),
  };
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
