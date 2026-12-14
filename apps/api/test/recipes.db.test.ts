/**
 * The recipe editors and publishing against a migrated database: service works from the
 * published menu, recipe edits wait for the next publish, and orders keep the recipe they were
 * ordered from. Skipped without DATABASE_URL.
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { Principal } from '@plateguard/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/common/prisma.service.js';
import { RecipesRepository } from '../src/modules/recipes/recipes.repository.js';
import {
  makesCycle,
  publishWarnings,
  RecipesService,
} from '../src/modules/recipes/recipes.service.js';
import { MenuRepository } from '../src/modules/service/menu.repository.js';
import { ServiceRepository } from '../src/modules/service/service.repository.js';
import { ServiceService } from '../src/modules/service/service.service.js';

const hasDb = !!process.env.DATABASE_URL;

describe('publishWarnings', () => {
  const couscous = (contains: string[]) => ({
    kind: 'dish' as const,
    id: 'd',
    name: 'Tajine',
    components: [
      {
        id: 'c',
        name: 'Couscous',
        omittable: false,
        premixed: false,
        suitableForSevere: false,
        preparedWith: [],
        components: [],
        substitutions: [],
        ingredients: [{ id: 'i', name: 'Couscous', contains, mayContain: [], verified: true }],
      },
    ],
  });
  it('warns when an ingredient lacks an allergen the library expects', () => {
    expect(publishWarnings([couscous([])])).toEqual([
      expect.objectContaining({
        code: 'LIBRARY_ALLERGEN_MISSING',
        name: 'Couscous',
        allergens: ['GLUTEN_WHEAT'],
      }),
    ]);
    expect(publishWarnings([couscous(['GLUTEN'])])).toEqual([]);
  });
  it('stays quiet once the label check confirmed it absent', () => {
    expect(publishWarnings([couscous([])], new Map([['i', ['GLUTEN_WHEAT']]]))).toEqual([]);
  });
});

describe('makesCycle', () => {
  const graph = new Map([
    ['a', ['b']],
    ['b', ['c']],
  ]);
  it('finds a component that would contain itself', () => {
    expect(makesCycle(graph, 'c', ['a'])).toBe(true);
    expect(makesCycle(graph, 'a', ['a'])).toBe(true);
  });
  it('allows a shared child', () => {
    expect(makesCycle(graph, 'd', ['b', 'c'])).toBe(false);
  });
});

describe.skipIf(!hasDb)('recipes and publishing', () => {
  const prisma = new PrismaService();
  const db = prisma.system();
  const recipes = new RecipesService(new RecipesRepository(prisma));
  const service = new ServiceService(new ServiceRepository(prisma), new MenuRepository(prisma));
  const org = randomUUID();
  const loc = randomUUID();
  const userId = randomUUID();
  const ctx = { organizationId: org, locationIds: [loc], userId };
  const location = { id: loc, organizationId: org };
  const grant = (role: 'CHEF' | 'COOK' | 'MANAGER'): Principal => ({
    userId,
    grants: [{ organizationId: org, role, locationId: loc }],
  });
  const chef = grant('CHEF');
  let soupId = '';
  let breadId = '';
  let soupComponentId = '';

  beforeAll(async () => {
    await db.user.create({ data: { id: userId, name: 'Test chef' } });
    await db.organization.create({ data: { id: org, name: 'Test', plan: 'test' } });
    await db.location.create({
      data: { id: loc, organizationId: org, name: 'Test', slug: `r-${loc}` },
    });
    const floor = await db.floor.create({ data: { locationId: loc, name: 'In', sortOrder: 0 } });
    await db.servicePoint.create({
      data: { locationId: loc, floorId: floor.id, label: '1', seats: 2, qrToken: `r-${loc}` },
    });
  });

  afterAll(() => prisma.onModuleDestroy());

  it("keeps the waiters' allergy list: own options need a known allergen, removed quick picks drop out", async () => {
    expect(await recipes.allergyOptions(ctx, loc)).toEqual({ quick: null, own: [] });
    await expect(
      recipes.saveAllergyOptions(ctx, loc, {
        quick: null,
        own: [{ id: 'a', name: 'Kiwi', allergen: 'KIWI' }],
      }),
    ).rejects.toMatchObject({ response: { code: 'UNKNOWN_ALLERGEN' } });
    const saved = await recipes.saveAllergyOptions(ctx, loc, {
      quick: ['COELIAC', 'own:rye', 'own:gone', 'NOT_AN_OPTION', 'COELIAC'],
      own: [
        { id: 'rye', name: ' Rye allergy ', allergen: 'GLUTEN_RYE' },
        { id: 'coriander', name: 'Coriander', allergen: null },
      ],
    });
    expect(saved.quick).toEqual(['COELIAC', 'own:rye']);
    expect(saved.own[0]?.name).toBe('Rye allergy');
    expect((await service.getMenu(ctx, loc, 'en')).allergyOptions).toEqual(saved);
    const event = await db.auditEvent.findFirst({
      where: { entityId: loc, type: 'location.allergy_options_set' },
    });
    expect(event?.payload).toMatchObject({ quick: ['COELIAC', 'own:rye'] });
  });

  it('never offers a guest condition as an ingredient allergen', async () => {
    // The test database may not be seeded: make sure both kinds of row exist.
    await db.allergen.upsert({
      where: { code: 'GLUTEN' },
      update: {},
      create: { code: 'GLUTEN', isEu14: true },
    });
    await db.allergen.upsert({
      where: { code: 'COELIAC' },
      update: {},
      create: { code: 'COELIAC', parentCode: 'GLUTEN', isCondition: true },
    });
    const codes = (await recipes.allergens(ctx, 'nl')).map((a) => a.code);
    expect(codes).toContain('GLUTEN');
    expect(codes).not.toContain('COELIAC');
  });

  it('only a role with ingredient.verify can mark an ingredient verified', async () => {
    const input = {
      name: 'Tomato',
      synonyms: ['tomaat'],
      contains: [],
      mayContain: [],
      absentConfirmed: [],
    };
    await expect(
      recipes.saveIngredient(ctx, grant('COOK'), location, null, {
        ...input,
        verified: true,
      }),
    ).rejects.toThrow();
    const tomato = await recipes.saveIngredient(ctx, chef, location, null, {
      ...input,
      verified: true,
    });
    expect(tomato.verifiedAt).not.toBeNull();
    const bread = await recipes.saveIngredient(ctx, chef, location, null, {
      name: 'Bread',
      synonyms: [],
      contains: ['GLUTEN_WHEAT'],
      mayContain: [],
      absentConfirmed: [],
      verified: true,
    });
    breadId = bread.id;
    const soupC = await recipes.saveComponent(ctx, null, {
      name: 'Soup',
      nameNl: 'Soep',
      omittable: false,
      premixed: false,
      suitableForSevere: false,
      ingredientIds: [tomato.id],
      equipmentIds: [],
      childIds: [],
      substitutions: [],
    });
    soupComponentId = soupC.id;
    soupId = (
      await recipes.saveDish(ctx, loc, null, {
        name: 'Tomato soup',
        nameNl: 'Tomatensoep',
        course: 1,
        category: 'Starters',
        subcategory: ' Soups ',
        priceCents: 850,
        vatRate: 9,
        drink: false,
        contains: [],
        mayContain: [],
        allergensChecked: false,
        componentIds: [soupC.id],
      })
    ).id;
  });

  it('changing the allergens drops the verification', async () => {
    const [tomato] = (await recipes.ingredients(ctx)).filter((i) => i.name === 'Tomato');
    const edited = await recipes.saveIngredient(ctx, chef, location, tomato!.id, {
      name: 'Tomato',
      synonyms: [],
      contains: ['CELERY'],
      mayContain: [],
      absentConfirmed: [],
      verified: false,
    });
    expect(edited.verifiedAt).toBeNull();
    expect(edited.usedIn).toBe(1);
  });

  it('refuses to verify couscous without gluten unless the label check confirms it', async () => {
    const couscous = {
      name: 'Couscous',
      synonyms: [],
      contains: [],
      mayContain: [],
      absentConfirmed: [],
    };
    await expect(
      recipes.saveIngredient(ctx, chef, location, null, { ...couscous, verified: true }),
    ).rejects.toMatchObject({
      response: { code: 'LIBRARY_ALLERGEN_UNCONFIRMED', details: { allergens: ['GLUTEN_WHEAT'] } },
    });
    // Unverified it saves, and nothing is confirmed.
    const draft = await recipes.saveIngredient(ctx, chef, location, null, {
      ...couscous,
      absentConfirmed: ['GLUTEN_WHEAT'],
      verified: false,
    });
    expect(draft).toMatchObject({ verifiedAt: null, absentConfirmed: [] });
    const gf = await recipes.saveIngredient(ctx, chef, location, draft.id, {
      ...couscous,
      name: 'Couscous (label checked)',
      absentConfirmed: ['GLUTEN_WHEAT', 'MILK'],
      verified: true,
    });
    // Only what the library expects is kept.
    expect(gf).toMatchObject({ absentConfirmed: ['GLUTEN_WHEAT'] });
    expect(gf.verifiedAt).not.toBeNull();
  });

  it('warns before publishing what is unverified, and publishes the draft as version 1', async () => {
    let menu = await recipes.setMenuItems(ctx, loc, [soupId]);
    expect(menu).toMatchObject({ dishIds: [soupId], changed: true, published: null });
    expect(menu.warnings).toEqual([
      expect.objectContaining({ code: 'UNVERIFIED_INGREDIENT', name: 'Tomato' }),
    ]);
    menu = await recipes.publish(ctx, loc, userId);
    expect(menu).toMatchObject({ changed: false, published: { version: 1, dishCount: 1 } });
    expect((await service.getMenu(ctx, loc, 'nl')).dishes).toEqual([
      expect.objectContaining({
        name: 'Tomatensoep',
        course: 1,
        category: 'Starters',
        subcategory: 'Soups',
      }),
    ]);
  });

  it('a recipe edit reaches service only after publishing; orders keep their version', async () => {
    await service.saveSeat(
      ctx,
      loc,
      '1',
      1,
      { allergies: [{ allergen: 'GLUTEN', severity: 'SEVERE' }], noAllergy: false },
      userId,
    );
    // Ordered from version 1: no gluten, so no alert (tomato is unverified: UNKNOWN).
    const before = await service.order(ctx, loc, '1', 1, soupId, userId);
    const plate = before.bySeat[0]!.orders[0]!;
    const v1 = await db.plateOrder.findUniqueOrThrow({ where: { id: plate.id } });
    expect(v1.menuVersionId).not.toBeNull();

    await recipes.saveComponent(ctx, soupComponentId, {
      name: 'Soup',
      nameNl: 'Soep',
      omittable: false,
      premixed: false,
      suitableForSevere: false,
      ingredientIds: [breadId],
      equipmentIds: [],
      childIds: [],
      substitutions: [],
    });
    expect((await recipes.menu(ctx, loc)).changed).toBe(true);
    // Service still has version 1: the soup has no bread yet.
    const live = (await service.getMenu(ctx, loc, 'en')).dishes[0]!;
    expect(live.components[0]!.ingredients.map((i) => i.name)).toEqual(['Tomato']);

    const published = await recipes.publish(ctx, loc, userId);
    expect(published.versions.map((v) => v.version)).toEqual([2, 1]);
    // The open order was placed from version 1 and is still judged with that recipe.
    const alerts = await service.alerts(ctx, loc, 'en', userId);
    expect(alerts.map((a) => a.kind)).toEqual(['unknown']);
    // A new order uses version 2, with bread: do not serve.
    await service.order(ctx, loc, '1', 1, soupId, userId, 'Checked with the chef');
    expect((await service.alerts(ctx, loc, 'en', userId)).map((a) => a.kind)).toEqual([
      'stop',
      'unknown',
    ]);
  });

  it('only dishes on the published menu can be ordered', async () => {
    const offMenu = await recipes.saveDish(ctx, loc, null, {
      name: 'Secret',
      course: 1,
      priceCents: null,
      vatRate: 9,
      drink: false,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [soupComponentId],
    });
    await expect(service.order(ctx, loc, '1', 2, offMenu.id, userId)).rejects.toThrow();
  });

  it('keeps the layout the owner made for the order screens, and forgets it when emptied', async () => {
    expect((await service.getMenu(ctx, loc, 'en')).layout).toBeNull();
    const layout = {
      groups: [{ name: 'Drinks', color: 'amber' as const, categories: ['Wines', 'Coffee'] }],
    };
    await recipes.saveMenuLayout(ctx, loc, layout);
    expect((await service.getMenu(ctx, loc, 'en')).layout).toEqual(layout);
    await recipes.saveMenuLayout(ctx, loc, { groups: [] });
    expect((await service.getMenu(ctx, loc, 'en')).layout).toBeNull();
  });

  it('a drink has no course and is offered without any card', async () => {
    const tea = await recipes.saveDish(ctx, loc, null, {
      name: 'Tea',
      course: 3,
      priceCents: 300,
      vatRate: 9,
      drink: true,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [],
    });
    expect(tea).toMatchObject({ drink: true, course: 0 });
    const menu = await service.getMenu(ctx, loc, 'en');
    expect(menu.drinks.map((d) => d.name)).toContain('Tea');
    expect(menu.cards.flatMap((c) => c.dishIds)).not.toContain(tea.id);
  });

  it('a drink keeps its own allergens and label check; a dish keeps none', async () => {
    const beer = {
      name: 'Pils',
      course: 0,
      priceCents: 450,
      vatRate: 21 as const,
      drink: true,
      contains: ['GLUTEN_BARLEY'],
      mayContain: [],
      allergensChecked: true,
      componentIds: [],
    };
    const saved = (await recipes.saveDish(ctx, loc, null, beer))!;
    expect(saved).toMatchObject({ contains: ['GLUTEN_BARLEY'], allergensChecked: true });
    const row = await db.dish.findUniqueOrThrow({ where: { id: saved.id } });
    // Saved again unchanged: the check keeps its time. Unticked: unchecked again.
    await recipes.saveDish(ctx, loc, saved.id, beer);
    expect(
      (await db.dish.findUniqueOrThrow({ where: { id: saved.id } })).allergensCheckedAt,
    ).toEqual(row.allergensCheckedAt);
    expect(
      await recipes.saveDish(ctx, loc, saved.id, { ...beer, allergensChecked: false }),
    ).toMatchObject({ allergensChecked: false });
    const drink = (await service.getMenu(ctx, loc, 'en')).drinks.find((d) => d.id === saved.id);
    expect(drink).toMatchObject({ contains: ['GLUTEN_BARLEY'], checked: false });
  });

  it('a lunch card is published on its own; service sees both cards and orders from it', async () => {
    const lunchDish = await recipes.saveDish(ctx, loc, null, {
      name: 'Club sandwich',
      course: 1,
      priceCents: null,
      vatRate: 9,
      drink: false,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [soupComponentId],
    });
    let cards = await recipes.createMenu(ctx, loc, {
      name: 'Lunch',
      from: '11:00',
      until: '17:00',
      startsOn: null,
      endsOn: null,
    });
    const lunch = cards.find((c) => c.name === 'Lunch')!;
    expect(lunch).toMatchObject({ from: '11:00', until: '17:00', published: false });
    // The first card is untouched by the lunch draft.
    await recipes.setMenuItems(ctx, loc, [lunchDish.id], lunch.id);
    expect(
      (await recipes.menu(ctx, loc, cards.find((c) => c.name === 'Menu')!.id)).dishIds,
    ).toEqual([soupId]);
    await expect(service.order(ctx, loc, '1', 2, lunchDish.id, userId)).rejects.toThrow();

    await recipes.publish(ctx, loc, userId, lunch.id);
    const menu = await service.getMenu(ctx, loc, 'en');
    // By opening time: the lunch card (11:00) before the card without times.
    expect(menu.cards.map((c) => [c.name, c.dishIds])).toEqual([
      ['Lunch', [lunchDish.id]],
      ['Menu', [soupId]],
    ]);
    await service.order(ctx, loc, '1', 2, lunchDish.id, userId);
    const plate = await db.plateOrder.findFirstOrThrow({ where: { dishId: lunchDish.id } });
    const version = await db.menuVersion.findUniqueOrThrow({ where: { id: plate.menuVersionId! } });
    expect(version.menuId).toBe(lunch.id);

    // A published card stays: its versions are what orders were judged from.
    await expect(recipes.deleteMenu(ctx, loc, lunch.id)).rejects.toThrow();
    const none = { from: null, until: null, startsOn: null, endsOn: null };
    cards = await recipes.createMenu(ctx, loc, { name: 'Ontbijt', ...none });
    const breakfast = cards.find((c) => c.name === 'Ontbijt')!;
    cards = await recipes.deleteMenu(ctx, loc, breakfast.id);
    expect(cards.map((c) => c.name)).toEqual(['Lunch', 'Menu']);

    // Next week's lunch: a copy with the same dishes, off the menu until its days come.
    cards = await recipes.copyMenu(ctx, loc, lunch.id, {
      ...none,
      name: 'Lunch next week',
      startsOn: '2999-01-01',
      endsOn: '2999-01-07',
    });
    const copy = cards.find((c) => c.name === 'Lunch next week')!;
    expect(copy).toMatchObject({ startsOn: '2999-01-01', published: false });
    expect((await recipes.menu(ctx, loc, copy.id)).dishIds).toEqual([lunchDish.id]);
    await recipes.publish(ctx, loc, userId, copy.id);
    expect((await service.getMenu(ctx, loc, 'en')).cards.map((c) => c.name)).toEqual([
      'Lunch',
      'Menu',
    ]);

    // A card past its last day leaves service, and its dishes can no longer be ordered.
    await recipes.updateMenu(ctx, loc, lunch.id, {
      ...none,
      name: 'Lunch',
      startsOn: '2000-01-01',
      endsOn: '2000-01-07',
    });
    expect((await service.getMenu(ctx, loc, 'en')).cards.map((c) => c.name)).toEqual(['Menu']);
    await expect(service.order(ctx, loc, '1', 2, lunchDish.id, userId)).rejects.toThrow();
  });

  it('merges a menu imported twice: one of each identical dish and component', async () => {
    const part = (name: string, ingredientIds: string[]) =>
      recipes.saveComponent(ctx, null, {
        name,
        omittable: false,
        premixed: false,
        suitableForSevere: false,
        ingredientIds,
        equipmentIds: [],
        childIds: [],
        substitutions: [],
      });
    const dish = (name: string, componentIds: string[]) =>
      recipes.saveDish(ctx, loc, null, {
        name,
        course: 1,
        priceCents: null,
        vatRate: 9,
        drink: false,
        contains: [],
        mayContain: [],
        allergensChecked: false,
        componentIds,
      });
    const first = await part('Blondie base', []);
    const again = await part('blondie base ', []);
    const a = await dish('Blondie', [first.id]);
    const b = await dish('Blondie', [again.id]);
    // Same name, other recipe: left for the owner.
    await dish('Brownie', [first.id]);
    await dish('Brownie', [soupComponentId]);
    const cards = await recipes.createMenu(ctx, loc, {
      name: 'Sweets',
      from: null,
      until: null,
      startsOn: null,
      endsOn: null,
    });
    const sweets = cards.find((c) => c.name === 'Sweets')!;
    await recipes.setMenuItems(ctx, loc, [b.id], sweets.id);

    const result = await recipes.mergeDuplicates(ctx, loc);
    expect(result).toEqual({ dishes: 1, components: 1, differing: ['Brownie'] });
    const blondies = (await recipes.dishes(ctx, loc)).filter((d) => d.name === 'Blondie');
    expect(blondies).toHaveLength(1);
    const kept = blondies[0]!;
    expect(kept.componentIds).toHaveLength(1);
    expect((await recipes.menu(ctx, loc, sweets.id)).dishIds).toEqual([kept.id]);
    expect([a.id, b.id]).toContain(kept.id);
    expect(
      await db.auditEvent.count({ where: { type: { in: ['dish.merged', 'component.merged'] } } }),
    ).toBeGreaterThanOrEqual(2);
    // Nothing left to merge.
    expect(await recipes.mergeDuplicates(ctx, loc)).toEqual({
      dishes: 0,
      components: 0,
      differing: ['Brownie'],
    });
  });

  it('refuses a component that would contain itself', async () => {
    const outer = await recipes.saveComponent(ctx, null, {
      name: 'Outer',
      omittable: false,
      premixed: false,
      suitableForSevere: false,
      ingredientIds: [],
      equipmentIds: [],
      childIds: [soupComponentId],
      substitutions: [],
    });
    await expect(
      recipes.saveComponent(ctx, soupComponentId, {
        name: 'Soup',
        omittable: false,
        premixed: false,
        suitableForSevere: false,
        ingredientIds: [breadId],
        equipmentIds: [],
        childIds: [outer.id],
        substitutions: [],
      }),
    ).rejects.toThrow();
  });

  it('names an ingredient in Dutch for a Dutch menu, in English otherwise', async () => {
    const leek = await recipes.saveIngredient(ctx, chef, location, null, {
      name: 'Leek',
      nameNl: 'Prei',
      synonyms: [],
      contains: [],
      mayContain: [],
      absentConfirmed: [],
      verified: false,
    });
    expect(leek.nameNl).toBe('Prei');
    const menu = new MenuRepository(prisma);
    const nl = (await menu.ingredients(ctx, 'nl')).find((i) => i.id === leek.id)!;
    expect(nl.name).toBe('Prei');
    expect(nl.synonyms).toContain('Leek');
    expect((await menu.ingredients(ctx, 'en')).find((i) => i.id === leek.id)!.name).toBe('Leek');
  });

  it('deletes an ingredient only when no component uses it; a guest allergy to it stays', async () => {
    // Bread is in the soup component: deleting it would drop gluten from the dish.
    await expect(recipes.deleteIngredient(ctx, breadId)).rejects.toMatchObject({
      response: { code: 'INGREDIENT_IN_USE', details: { components: ['Soup'] } },
    });
    const spare = await recipes.saveIngredient(ctx, chef, location, null, {
      name: 'Celery',
      nameNl: 'Selderij',
      synonyms: [],
      contains: ['CELERY'],
      mayContain: [],
      absentConfirmed: [],
      verified: false,
    });
    // One guest here, one at the group's other location: this session cannot see that one.
    const loc2 = randomUUID();
    await db.location.create({
      data: { id: loc2, organizationId: org, name: 'Second', slug: `r-${loc2}` },
    });
    const floor2 = await db.floor.create({ data: { locationId: loc2, name: 'In', sortOrder: 0 } });
    await db.servicePoint.create({
      data: { locationId: loc2, floorId: floor2.id, label: '1', seats: 2, qrToken: `r2-${loc2}` },
    });
    const guests = [];
    for (const l of [loc, loc2]) {
      const point = await db.servicePoint.findFirstOrThrow({ where: { locationId: l } });
      const visit = await db.visit.create({
        data: { locationId: l, servicePointId: point.id, openedById: userId },
      });
      const guest = await db.guest.create({ data: { visitId: visit.id, locationId: l, seat: 1 } });
      await db.guestAllergy.create({
        data: { guestId: guest.id, locationId: l, ingredientId: spare.id, recordedById: userId },
      });
      guests.push(guest.id);
    }
    await recipes.deleteIngredient(ctx, spare.id);
    expect((await recipes.ingredients(ctx)).some((i) => i.id === spare.id)).toBe(false);
    for (const guestId of guests)
      expect(await db.guestAllergy.findFirstOrThrow({ where: { guestId } })).toMatchObject({
        ingredientId: null,
        customLabel: 'Selderij / Celery',
        customKey: 'selderij / celery',
      });
    await expect(recipes.deleteIngredient(ctx, spare.id)).rejects.toMatchObject({
      response: { code: 'INGREDIENT_NOT_FOUND' },
    });
  });
  it('a published dish made a drink leaves the food card and shows with the drinks', async () => {
    const dish = (await service.getMenu(ctx, loc, 'en')).dishes.find((d) => d.id === soupId)!;
    await recipes.saveDish(ctx, loc, dish.id, {
      name: dish.name,
      course: 0,
      priceCents: 500,
      vatRate: 21,
      drink: true,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [],
    });
    const menu = await service.getMenu(ctx, loc, 'en');
    expect(menu.dishes.some((d) => d.id === dish.id)).toBe(false);
    expect(menu.cards.flatMap((c) => c.dishIds)).not.toContain(dish.id);
    expect(menu.drinks.some((d) => d.id === dish.id)).toBe(true);
    // Back to a dish, for the tests after this one.
    await recipes.saveDish(ctx, loc, soupId, {
      name: dish.name,
      course: 1,
      priceCents: null,
      vatRate: 9,
      drink: false,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [soupComponentId],
    });
  });

  it('deletes a dish from Receptuur and the drafts; the published card and orders keep it', async () => {
    expect(await db.menuItem.count({ where: { dishId: soupId } })).toBe(1);
    const plate = await db.plateOrder.findFirstOrThrow({ where: { dishId: soupId } });
    await recipes.deleteDish(ctx, loc, soupId);
    expect((await recipes.dishes(ctx, loc)).some((d) => d.id === soupId)).toBe(false);
    expect(await db.menuItem.count({ where: { dishId: soupId } })).toBe(0);
    // Service keeps the published card until the next publish; the order still names its dish.
    expect((await service.getMenu(ctx, loc, 'en')).dishes.some((d) => d.id === soupId)).toBe(true);
    expect(await db.dish.findUniqueOrThrow({ where: { id: plate.dishId! } })).toMatchObject({
      name: 'Tomato soup',
      deletedAt: expect.any(Date),
    });
    await expect(recipes.deleteDish(ctx, loc, soupId)).rejects.toMatchObject({
      response: { code: 'DISH_NOT_FOUND' },
    });
    await expect(
      recipes.saveDish(ctx, loc, soupId, {
        name: 'Back',
        course: 1,
        priceCents: null,
        vatRate: 9,
        drink: false,
        contains: [],
        mayContain: [],
        allergensChecked: false,
        componentIds: [],
      }),
    ).rejects.toMatchObject({ response: { code: 'DISH_NOT_FOUND' } });
    expect(await db.auditEvent.count({ where: { entityId: soupId, type: 'dish.deleted' } })).toBe(
      1,
    );
  });

  it('offers an ingredient alternative in every dish with it, unless the dish turns it off', async () => {
    const base = { synonyms: [], mayContain: [], verified: true };
    const gf = await recipes.saveIngredient(ctx, chef, location, null, {
      ...base,
      name: 'Gluten-free couscous',
      contains: [],
      absentConfirmed: ['GLUTEN_WHEAT'],
    });
    const couscous = await recipes.saveIngredient(ctx, chef, location, null, {
      ...base,
      name: 'Couscous',
      contains: ['GLUTEN_WHEAT'],
      absentConfirmed: [],
      alternatives: [{ replacementId: gf.id, suitableForSevere: false }],
    });
    expect(couscous.alternatives).toEqual([{ replacementId: gf.id, suitableForSevere: false }]);
    // A save that leaves alternatives out keeps them.
    const again = await recipes.saveIngredient(ctx, chef, location, couscous.id, {
      ...base,
      name: 'Couscous',
      contains: ['GLUTEN_WHEAT'],
      absentConfirmed: [],
    });
    expect(again.alternatives).toHaveLength(1);
    await expect(
      recipes.saveIngredient(ctx, chef, location, couscous.id, {
        ...base,
        name: 'Couscous',
        contains: ['GLUTEN_WHEAT'],
        absentConfirmed: [],
        alternatives: [{ replacementId: couscous.id, suitableForSevere: false }],
      }),
    ).rejects.toMatchObject({ response: { code: 'INGREDIENT_ALTERNATIVE_SELF' } });

    const salad = await recipes.saveComponent(ctx, null, {
      name: 'Couscous salad',
      omittable: false,
      premixed: false,
      suitableForSevere: false,
      ingredientIds: [couscous.id],
      equipmentIds: [],
      childIds: [],
      substitutions: [],
    });
    const dish = await recipes.saveDish(ctx, loc, null, {
      name: 'Couscous salad',
      course: 1,
      priceCents: null,
      vatRate: 9,
      drink: false,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [salad.id],
    });
    expect(dish.swapsOff).toEqual([]);
    await recipes.setMenuItems(ctx, loc, [dish.id]);
    await recipes.publish(ctx, loc, userId);
    await service.saveSeat(
      ctx,
      loc,
      '1',
      2,
      { allergies: [{ allergen: 'GLUTEN', severity: 'ALLERGY' }], noAllergy: false },
      userId,
    );
    const ordered = await service.order(ctx, loc, '1', 2, dish.id, userId);
    const plateId = ordered.bySeat.find((s) => s.seat === 2)!.orders.at(-1)!.id;
    expect(await db.plateModification.findMany({ where: { plateId } })).toEqual([
      expect.objectContaining({
        componentId: salad.id,
        action: 'SUBSTITUTE',
        ingredientId: couscous.id,
        substituteId: gf.id,
      }),
    ]);

    // Turned off in this dish: the couscous stays, so the plate cannot go out.
    await recipes.saveDish(ctx, loc, dish.id, {
      name: 'Couscous salad',
      course: 1,
      priceCents: null,
      vatRate: 9,
      drink: false,
      contains: [],
      mayContain: [],
      allergensChecked: false,
      componentIds: [salad.id],
      swapsOff: [couscous.id],
    });
    await recipes.publish(ctx, loc, userId);
    const off = await service.order(ctx, loc, '1', 2, dish.id, userId, 'Checked with the chef');
    const offId = off.bySeat.find((s) => s.seat === 2)!.orders.at(-1)!.id;
    expect(offId).not.toBe(plateId);
    expect(await db.plateModification.count({ where: { plateId: offId } })).toBe(0);
    expect((await db.assessment.findUniqueOrThrow({ where: { plateId: offId } })).outcome).toBe(
      'DO_NOT_SERVE',
    );
  });
});
