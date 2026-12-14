import { describe, expect, it } from 'vitest';
import { createMemoryClient } from '../api/memory-client';
import { importDishes } from './MenuImport';

describe('menu import', () => {
  it('saves dishes unverified, shares components and ingredients, and only touches the draft', async () => {
    const { admin } = createMemoryClient();
    const loc = 'loc';
    const before = await admin.menuDraft(loc);
    const friesBefore = (await admin.components(loc)).filter((c) => c.name === 'Fries').length;
    const fries = {
      name: 'Fries',
      ingredients: [{ name: 'Potato', contains: [], mayContain: [] }],
    };
    const imported = [
      {
        name: 'Steak',
        category: 'Mains',
        priceCents: 2400,
        description: null,
        components: [
          { name: 'Steak', ingredients: [{ name: 'Beef', contains: [], mayContain: [] }] },
          fries,
        ],
      },
      {
        name: 'Fish',
        category: 'Mains',
        priceCents: 2200,
        description: null,
        components: [
          { name: 'Cod', ingredients: [{ name: 'Cod', contains: ['FISH'], mayContain: [] }] },
          fries,
        ],
      },
    ];
    expect(await importDishes(admin, loc, imported)).toEqual({ added: 2, reused: 0 });
    const ingredients = await admin.ingredients(loc);
    const cod = ingredients.find((i) => i.name === 'Cod')!;
    expect(cod.contains).toEqual(['FISH']);
    expect(cod.verifiedAt).toBeNull();
    expect(ingredients.filter((i) => i.name === 'Potato')).toHaveLength(1);
    // The fries of both dishes are one component: the demo's own, which has the same potato.
    expect((await admin.components(loc)).filter((c) => c.name === 'Fries')).toHaveLength(
      Math.max(friesBefore, 1),
    );
    const after = await admin.menuDraft(loc);
    expect(after.dishIds.length).toBe(before.dishIds.length + 2);
    expect(after.versions).toEqual(before.versions);

    // The same menu again: nothing new, the dishes are already there.
    const counts = async () => [
      (await admin.dishes(loc)).length,
      (await admin.components(loc)).length,
    ];
    const was = await counts();
    expect(await importDishes(admin, loc, imported)).toEqual({ added: 0, reused: 2 });
    expect(await counts()).toEqual(was);
    expect((await admin.menuDraft(loc)).dishIds).toEqual(after.dishIds);
  });

  it('uses an ingredient that is already there under a synonym', async () => {
    const { admin } = createMemoryClient();
    const loc = 'loc';
    const pepper = await admin.saveIngredient(loc, null, {
      name: 'Bell pepper',
      nameNl: 'Paprika',
      synonyms: ['Red pepper'],
      contains: [],
      mayContain: [],
      verified: true,
    });
    await importDishes(admin, loc, [
      {
        name: 'Hummus',
        category: null,
        priceCents: null,
        description: null,
        components: [
          { name: 'Hummus', ingredients: [{ name: 'Red pepper', contains: [], mayContain: [] }] },
        ],
      },
    ]);
    const ingredients = await admin.ingredients(loc);
    expect(ingredients.filter((i) => i.name === 'Red pepper')).toHaveLength(0);
    expect(ingredients.find((i) => i.id === pepper.id)?.verifiedAt).not.toBeNull();
  });
});
