import type {
  ComponentResponse,
  DishResponse,
  EquipmentResponse,
  IngredientResponse,
  MenuCardDraft,
  MenuCardSummary,
  MenuDraftResponse,
  MenuVersionSummary,
} from '@plateguard/contracts';
import {
  DEFAULT_TAXONOMY,
  missingAllergens,
  type Component,
  type ResolvedDish,
} from '@plateguard/domain';
import { ALLERGEN_NAMES } from '../allergens';
import { ApiError, type AdminClient } from './client';
import type { createMemorySetup } from './memory-setup';
import type { createMemoryIncidents } from './memory-incidents';
import type { createMemoryPos } from './memory-pos';
import type { createMemoryPrinters } from './memory-printers';

type Setup = ReturnType<typeof createMemorySetup>;
type PrinterAdmin = ReturnType<typeof createMemoryPrinters>['admin'];
type PosAdmin = ReturnType<typeof createMemoryPos>;
type IncidentAdmin = ReturnType<typeof createMemoryIncidents>['admin'];

/** The recipe database in memory, built from the demo dishes. For tests and offline demos. */
export function createMemoryAdmin(
  dishes: ResolvedDish[],
): Omit<
  AdminClient,
  | keyof Setup
  | 'settings'
  | 'saveSettings'
  | 'allergyOptions'
  | 'saveAllergyOptions'
  | 'saveMenuLayout'
  | 'profile'
  | 'saveProfile'
  | 'locations'
  | 'createLocation'
  | 'saveLocation'
  | 'closeRestaurant'
  | keyof PrinterAdmin
  | keyof PosAdmin
  | keyof IncidentAdmin
  | 'dashboard'
> {
  const ingredients = new Map<string, IngredientResponse>();
  const equipment = new Map<string, EquipmentResponse>();
  const components = new Map<string, ComponentResponse>();
  const walk = (c: Component) => {
    if (components.has(c.id)) return;
    for (const i of c.ingredients)
      ingredients.set(i.id, {
        id: i.id,
        name: i.name,
        nameNl: null,
        synonyms: [],
        contains: i.contains,
        mayContain: i.mayContain,
        absentConfirmed: [],
        supplier: null,
        brand: null,
        articleNumber: null,
        verifiedAt: i.verified ? new Date(0).toISOString() : null,
        verifiedSource: i.verified ? 'demo' : null,
        usedIn: 0,
        alternatives: [],
      });
    for (const e of c.preparedWith) equipment.set(e.id, { ...e });
    components.set(c.id, {
      id: c.id,
      name: c.name,
      nameNl: null,
      omittable: c.omittable,
      premixed: c.premixed,
      suitableForSevere: c.suitableForSevere,
      ingredientIds: c.ingredients.map((i) => i.id),
      equipmentIds: c.preparedWith.map((e) => e.id),
      childIds: c.components.map((x) => x.id),
      substitutions: c.substitutions.map((s) => ({
        replacementId: s.replacement.id,
        suitableForSevere: s.suitableForSevere,
      })),
    });
    c.components.forEach(walk);
    c.substitutions.forEach((s) => walk(s.replacement));
  };
  dishes.forEach((d) => d.components.forEach(walk));
  const dishRows = new Map<string, DishResponse>(
    dishes.map((d) => [
      d.id,
      {
        id: d.id,
        name: d.name,
        nameNl: null,
        course: 1,
        category: null,
        subcategory: null,
        priceCents: null,
        vatRate: 9,
        drink: false,
        contains: [],
        mayContain: [],
        allergensChecked: false,
        componentIds: d.components.map((c) => c.id),
        swapsOff: [],
      },
    ]),
  );
  // The demo's one card, published; more can be added.
  type Card = MenuCardSummary & {
    draft: string[];
    publishedDraft: string | null;
    fingerprint: string;
    versions: MenuVersionSummary[];
  };
  const first = dishes.map((d) => d.id);
  const cards: Card[] = [
    {
      id: 'menu',
      name: 'Menu',
      from: null,
      until: null,
      startsOn: null,
      endsOn: null,
      published: true,
      draft: first,
      publishedDraft: JSON.stringify(first),
      fingerprint: '',
      versions: [
        { id: 'v1', version: 1, publishedAt: new Date(0).toISOString(), dishCount: first.length },
      ],
    },
  ];
  // Like the API: by opening time, cards without one last.
  const ordered = () => [...cards].sort((a, b) => (a.from ?? '~').localeCompare(b.from ?? '~'));
  const card = (menuId?: string) => {
    const c = menuId ? cards.find((x) => x.id === menuId) : ordered()[0];
    if (!c) throw new ApiError(404, 'MENU_NOT_FOUND');
    return c;
  };
  const summaries = (): MenuCardSummary[] =>
    ordered().map(({ id, name, from, until, startsOn, endsOn, published }) => ({
      id,
      name,
      from,
      until,
      startsOn,
      endsOn,
      published,
    }));
  let nextId = 1;
  const id = (prefix: string) => `${prefix}-new-${nextId++}`;
  const usedIn = (i: IngredientResponse) => ({
    ...i,
    usedIn: [...components.values()].filter((c) => c.ingredientIds.includes(i.id)).length,
  });
  const fingerprint = (draft: string[]) =>
    JSON.stringify([
      draft,
      [...components.values()],
      [...ingredients.values()],
      [...dishRows.values()],
    ]);
  cards[0]!.fingerprint = fingerprint(first);

  const menu = ({ id, name, draft, publishedDraft, versions, ...c }: Card): MenuDraftResponse => ({
    menuId: id,
    name,
    dishIds: draft,
    changed: publishedDraft !== JSON.stringify(draft) || c.fingerprint !== fingerprint(draft),
    published: versions[0] ?? null,
    versions,
    warnings: draft.flatMap((dishId) => {
      const dish = dishRows.get(dishId)!;
      const seen = new Set<string>();
      const visit = (cid: string): IngredientResponse[] => {
        if (seen.has(cid)) return [];
        seen.add(cid);
        const c = components.get(cid)!;
        return [...c.ingredientIds.map((i) => ingredients.get(i)!), ...c.childIds.flatMap(visit)];
      };
      const used = dish.componentIds.flatMap(visit);
      const base = { dishId, dishName: dish.name };
      return [
        ...used.flatMap((i) => {
          const allergens = missingAllergens(i).contains;
          return allergens.length
            ? [{ ...base, code: 'LIBRARY_ALLERGEN_MISSING' as const, name: i.name, allergens }]
            : [];
        }),
        ...used
          .filter((i) => !i.verifiedAt)
          .map((i) => ({ ...base, code: 'UNVERIFIED_INGREDIENT' as const, name: i.name })),
      ];
    }),
  });

  const addCard = (body: MenuCardDraft, draft: string[]) => {
    cards.push({
      id: id('menu'),
      name: body.name,
      from: body.from ?? null,
      until: body.until ?? null,
      startsOn: body.startsOn ?? null,
      endsOn: body.endsOn ?? null,
      published: false,
      draft,
      publishedDraft: null,
      fingerprint: '',
      versions: [],
    });
    return summaries();
  };

  return {
    allergens: async (_, locale) =>
      Object.entries(DEFAULT_TAXONOMY).map(([code, parent]) => ({
        code,
        parent,
        name: ALLERGEN_NAMES[code]?.[locale === 'nl' ? 'nl' : 'en'] ?? code,
      })),
    ingredients: async () => [...ingredients.values()].map(usedIn),
    saveIngredient: async (_, existing, body) => {
      const key = existing ?? id('i');
      const before = ingredients.get(key);
      if (existing && !before) throw new ApiError(404, 'INGREDIENT_NOT_FOUND');
      const draft = { contains: body.contains ?? [], mayContain: body.mayContain ?? [] };
      const expected = missingAllergens({
        ...draft,
        name: body.name,
        nameNl: body.nameNl,
      }).contains;
      const confirmed = body.absentConfirmed ?? [];
      const unconfirmed = expected.filter((c) => !confirmed.includes(c));
      if (body.verified && unconfirmed.length > 0)
        throw new ApiError(400, 'LIBRARY_ALLERGEN_UNCONFIRMED', { allergens: unconfirmed });
      const row: IngredientResponse = {
        id: key,
        name: body.name,
        nameNl: body.nameNl ?? null,
        synonyms: body.synonyms ?? [],
        contains: body.contains ?? [],
        mayContain: body.mayContain ?? [],
        absentConfirmed: body.verified ? confirmed.filter((c) => expected.includes(c)) : [],
        supplier: body.supplier ?? null,
        brand: body.brand ?? null,
        articleNumber: body.articleNumber ?? null,
        verifiedAt: body.verified ? (before?.verifiedAt ?? new Date().toISOString()) : null,
        verifiedSource: body.verified ? 'manual' : null,
        usedIn: 0,
        alternatives:
          body.alternatives?.map((a) => ({
            replacementId: a.replacementId,
            suitableForSevere: a.suitableForSevere ?? false,
          })) ??
          before?.alternatives ??
          [],
      };
      ingredients.set(key, row);
      return usedIn(row);
    },
    deleteIngredient: async (_, key) => {
      const row = ingredients.get(key);
      if (!row) throw new ApiError(404, 'INGREDIENT_NOT_FOUND');
      const users = [...components.values()].filter((c) => c.ingredientIds.includes(key));
      if (users.length)
        throw new ApiError(409, 'INGREDIENT_IN_USE', { components: users.map((c) => c.name) });
      ingredients.delete(key);
      for (const i of ingredients.values())
        i.alternatives = i.alternatives.filter((a) => a.replacementId !== key);
    },
    equipment: async () => [...equipment.values()],
    saveEquipment: async (_, existing, body) => {
      const row = { id: existing ?? id('e'), name: body.name, allergens: body.allergens ?? [] };
      equipment.set(row.id, row);
      return row;
    },
    components: async () => [...components.values()],
    saveComponent: async (_, existing, body) => {
      const row: ComponentResponse = {
        id: existing ?? id('c'),
        name: body.name,
        nameNl: body.nameNl ?? null,
        omittable: body.omittable ?? false,
        premixed: body.premixed ?? false,
        suitableForSevere: body.suitableForSevere ?? false,
        ingredientIds: body.ingredientIds ?? [],
        equipmentIds: body.equipmentIds ?? [],
        childIds: body.childIds ?? [],
        substitutions: (body.substitutions ?? []).map((s) => ({
          replacementId: s.replacementId,
          suitableForSevere: s.suitableForSevere ?? false,
        })),
      };
      components.set(row.id, row);
      return row;
    },
    dishes: async () => [...dishRows.values()],
    saveDish: async (_, existing, body) => {
      const row: DishResponse = {
        id: existing ?? id('d'),
        name: body.name,
        nameNl: body.nameNl ?? null,
        course: body.course ?? 0,
        category: body.category || null,
        subcategory: (body.category && body.subcategory) || null,
        priceCents: body.priceCents ?? null,
        vatRate: body.vatRate ?? 9,
        drink: body.drink ?? false,
        contains: body.drink ? (body.contains ?? []) : [],
        mayContain: body.drink ? (body.mayContain ?? []) : [],
        allergensChecked: !!body.drink && !!body.allergensChecked,
        componentIds: body.componentIds,
        swapsOff: body.swapsOff ?? dishRows.get(existing ?? '')?.swapsOff ?? [],
      };
      dishRows.set(row.id, row);
      return row;
    },
    deleteDish: async (_, dishId) => {
      dishRows.delete(dishId);
      for (const c of cards) c.draft = c.draft.filter((d) => d !== dishId);
    },
    menus: async () => summaries(),
    // Dishes only: the demo shares components already.
    mergeDuplicates: async () => {
      const seen = new Map<string, DishResponse>();
      const differing = new Set<string>();
      let dishes = 0;
      for (const d of [...dishRows.values()]) {
        const k = d.name.trim().toLocaleLowerCase();
        const keep = seen.get(k);
        if (!keep) seen.set(k, d);
        else if ([...keep.componentIds].sort().join() !== [...d.componentIds].sort().join())
          differing.add(d.name);
        else {
          for (const c of cards)
            c.draft = [...new Set(c.draft.map((id) => (id === d.id ? keep.id : id)))];
          dishRows.delete(d.id);
          dishes++;
        }
      }
      return { dishes, components: 0, differing: [...differing] };
    },
    createMenu: async (_, body) => addCard(body, []),
    updateMenu: async (_, menuId, body) => {
      Object.assign(card(menuId), {
        name: body.name,
        from: body.from ?? null,
        until: body.until ?? null,
        startsOn: body.startsOn ?? null,
        endsOn: body.endsOn ?? null,
      });
      return summaries();
    },
    copyMenu: async (_, menuId, body) => addCard(body, [...card(menuId).draft]),
    deleteMenu: async (_, menuId) => {
      const c = card(menuId);
      if (c.published) throw new ApiError(409, 'MENU_PUBLISHED');
      if (cards.length === 1) throw new ApiError(409, 'MENU_LAST');
      cards.splice(cards.indexOf(c), 1);
      return summaries();
    },
    menuDraft: async (_, menuId) => menu(card(menuId)),
    setMenuItems: async (_, dishIds, menuId) => {
      const c = card(menuId);
      c.draft = [...new Set(dishIds)];
      return menu(c);
    },
    // The demo has no AI: it answers with two example drinks.
    importDrinks: async () => ({
      drinks: [
        {
          name: 'Fresh mint tea',
          nameNl: 'Verse muntthee',
          category: 'Warme dranken',
          priceCents: 375,
          vatRate: 9 as const,
        },
        {
          name: 'House red, glass',
          nameNl: 'Huiswijn rood, glas',
          category: 'Wijnen',
          priceCents: 550,
          vatRate: 21 as const,
        },
      ],
    }),
    // The demo has no AI: it answers with one example dish.
    importMenu: async () => ({
      dishes: [
        {
          name: 'Pasta pesto',
          nameNl: 'Pasta pesto',
          category: 'Hoofdgerechten',
          priceCents: 1650,
          description: 'Met basilicumpesto, pijnboompitten en Parmezaan',
          components: [
            {
              name: 'Pasta',
              nameNl: 'Pasta',
              ingredients: [
                {
                  name: 'Wheat pasta',
                  nameNl: 'Tarwepasta',
                  contains: ['GLUTEN', 'EGGS'],
                  mayContain: [],
                },
              ],
            },
            {
              name: 'Pesto',
              nameNl: 'Pesto',
              ingredients: [
                { name: 'Basil', nameNl: 'Basilicum', contains: [], mayContain: [] },
                { name: 'Pine nuts', nameNl: 'Pijnboompitten', contains: [], mayContain: ['NUTS'] },
                {
                  name: 'Parmesan',
                  nameNl: 'Parmezaanse kaas',
                  contains: ['MILK'],
                  mayContain: [],
                },
              ],
            },
          ],
        },
      ],
    }),
    allergenCard: async () => new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
    publishMenu: async (_, menuId) => {
      const c = card(menuId);
      if (c.draft.length === 0) throw new ApiError(400, 'MENU_EMPTY');
      c.publishedDraft = JSON.stringify(c.draft);
      c.fingerprint = fingerprint(c.draft);
      c.published = true;
      c.versions.unshift({
        id: `${c.id}-v${c.versions.length + 1}`,
        version: c.versions.length + 1,
        publishedAt: new Date().toISOString(),
        dishCount: c.draft.length,
      });
      return menu(c);
    },
  };
}
