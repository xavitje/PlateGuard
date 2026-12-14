import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AllergyOptions,
  MenuLayout,
  ComponentInput,
  DishInput,
  IngredientInput,
  MenuCardInput,
  MergeDuplicatesResponse,
  MenuCardSummary,
  MenuDraftResponse,
  MenuVersionSummary,
  PublishWarning,
} from '@plateguard/contracts';
import {
  ALLERGY_OPTIONS,
  can,
  isKnownAllergen,
  missingAllergens,
  ownOptionKey,
  type Component,
  type Principal,
  type ResolvedDish,
} from '@plateguard/domain';
import type { TenantContext } from '../auth/permissions.js';
import { RecipesRepository, type MenuSnapshot } from './recipes.repository.js';

/** Problems a chef should see before guests do. Publishing is still allowed: the engine says UNKNOWN. */
export function publishWarnings(
  dishes: ResolvedDish[],
  absentConfirmed: ReadonlyMap<string, string[]> = new Map(),
): PublishWarning[] {
  const warnings = new Map<string, PublishWarning>();
  const walk = (dish: ResolvedDish, c: Component) => {
    if (c.ingredients.length === 0 && c.components.length === 0)
      warnings.set(`${dish.id}:c:${c.id}`, {
        code: 'EMPTY_COMPONENT',
        dishId: dish.id,
        dishName: dish.name,
        name: c.name,
      });
    for (const i of c.ingredients) {
      const missing = missingAllergens({
        ...i,
        absentConfirmed: absentConfirmed.get(i.id) ?? [],
      }).contains;
      if (missing.length > 0)
        warnings.set(`${dish.id}:l:${i.id}`, {
          code: 'LIBRARY_ALLERGEN_MISSING',
          dishId: dish.id,
          dishName: dish.name,
          name: i.name,
          allergens: missing,
        });
      if (!i.verified)
        warnings.set(`${dish.id}:i:${i.id}`, {
          code: 'UNVERIFIED_INGREDIENT',
          dishId: dish.id,
          dishName: dish.name,
          name: i.name,
        });
    }
    for (const child of c.components) walk(dish, child);
    for (const s of c.substitutions) walk(dish, s.replacement);
  };
  for (const d of dishes) for (const c of d.components) walk(d, c);
  return [...warnings.values()];
}

/** True when adding parent → child edges makes a component contain itself. */
export function makesCycle(graph: Map<string, string[]>, parent: string, children: string[]) {
  const seen = new Set<string>();
  const stack = [...children];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === parent) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(graph.get(id) ?? []));
  }
  return false;
}

/**
 * The recipe database and the menu. Edits change the draft only; service keeps working from
 * the published version until someone with menu.publish publishes again.
 */
@Injectable()
export class RecipesService {
  constructor(private readonly repo: RecipesRepository) {}

  allergyOptions(ctx: TenantContext, locationId: string) {
    return this.repo.allergyOptions(ctx, locationId);
  }

  /** No groups means no layout of the owner's own: the screens use the defaults again. */
  saveMenuLayout(ctx: TenantContext, locationId: string, layout: MenuLayout) {
    return this.repo.saveMenuLayout(ctx, locationId, layout.groups.length ? layout : null);
  }

  /** Own options must point at an allergen the engine matches, or at none (checked by hand). */

  async saveAllergyOptions(ctx: TenantContext, locationId: string, input: AllergyOptions) {
    const own = input.own.map((o) => ({ ...o, name: o.name.trim() }));
    if (own.some((o) => o.allergen !== null && !isKnownAllergen(o.allergen)))
      throw new BadRequestException({ code: 'UNKNOWN_ALLERGEN' });
    const ids = own.map((o) => o.id);
    if (new Set(ids).size !== ids.length) throw new BadRequestException({ code: 'DUPLICATE_ID' });
    const keys = new Set([...ALLERGY_OPTIONS.map((o) => o.key), ...ids.map(ownOptionKey)]);
    // A quick pick of an option that was removed just drops out.
    const quick = input.quick && [...new Set(input.quick.filter((k) => keys.has(k)))];
    return this.repo.saveAllergyOptions(ctx, locationId, { quick, own });
  }

  allergens(ctx: TenantContext, locale: string) {
    return this.repo.allergens(ctx, locale);
  }

  ingredients(ctx: TenantContext) {
    return this.repo.ingredients(ctx);
  }

  async saveIngredient(
    ctx: TenantContext,
    user: Principal,
    location: { id: string; organizationId: string },
    id: string | null,
    input: IngredientInput,
  ) {
    if (input.verified && !can(user, 'ingredient.verify', location))
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        details: { permission: 'ingredient.verify' },
      });
    // The library expects gluten in couscous: a label check that says otherwise must say so.
    const expected = missingAllergens({ ...input, absentConfirmed: [] }).contains;
    const unconfirmed = expected.filter((c) => !input.absentConfirmed.includes(c));
    if (input.verified && unconfirmed.length > 0)
      throw new BadRequestException({
        code: 'LIBRARY_ALLERGEN_UNCONFIRMED',
        details: { allergens: unconfirmed },
      });
    const alternatives = input.alternatives?.map((a) => a.replacementId) ?? [];
    if (id && alternatives.includes(id))
      throw new BadRequestException({ code: 'INGREDIENT_ALTERNATIVE_SELF' });
    await this.requireAll(ctx, 'ingredient', alternatives);
    const absentConfirmed = input.verified
      ? input.absentConfirmed.filter((c) => expected.includes(c))
      : [];
    const saved = await this.repo.saveIngredient(
      ctx,
      id,
      { ...input, absentConfirmed },
      user.userId,
    );
    if (!saved) throw new NotFoundException({ code: 'INGREDIENT_NOT_FOUND' });
    return saved;
  }

  /** Refused while a component uses it: deleting must never quietly drop an allergen from a dish. */
  async deleteIngredient(ctx: TenantContext, id: string) {
    const result = await this.repo.deleteIngredient(ctx, id);
    if (!result) throw new NotFoundException({ code: 'INGREDIENT_NOT_FOUND' });
    if (!result.deleted)
      throw new ConflictException({
        code: 'INGREDIENT_IN_USE',
        details: { components: result.usedIn },
      });
  }

  equipment(ctx: TenantContext) {
    return this.repo.equipment(ctx);
  }

  async saveEquipment(
    ctx: TenantContext,
    id: string | null,
    input: { name: string; allergens: string[] },
  ) {
    const saved = await this.repo.saveEquipment(ctx, id, input);
    if (!saved) throw new NotFoundException({ code: 'EQUIPMENT_NOT_FOUND' });
    return saved;
  }

  components(ctx: TenantContext) {
    return this.repo.components(ctx);
  }

  async saveComponent(ctx: TenantContext, id: string | null, input: ComponentInput) {
    const replacements = input.substitutions.map((s) => s.replacementId);
    await this.requireAll(ctx, 'ingredient', input.ingredientIds);
    await this.requireAll(ctx, 'equipment', input.equipmentIds);
    await this.requireAll(ctx, 'component', [...input.childIds, ...replacements]);
    if (id && replacements.includes(id)) throw new BadRequestException({ code: 'COMPONENT_CYCLE' });
    if (id && makesCycle(await this.repo.componentGraph(ctx), id, input.childIds))
      throw new BadRequestException({ code: 'COMPONENT_CYCLE' });
    const saved = await this.repo.saveComponent(ctx, id, input);
    if (!saved) throw new NotFoundException({ code: 'COMPONENT_NOT_FOUND' });
    return saved;
  }

  dishes(ctx: TenantContext, locationId: string) {
    return this.repo.dishes(ctx, locationId);
  }

  async saveDish(ctx: TenantContext, locationId: string, id: string | null, input: DishInput) {
    await this.requireAll(ctx, 'component', input.componentIds);
    await this.requireAll(ctx, 'ingredient', input.swapsOff ?? []);
    const saved = await this.repo.saveDish(ctx, locationId, id, input);
    if (!saved) throw new NotFoundException({ code: 'DISH_NOT_FOUND' });
    return saved;
  }

  mergeDuplicates(ctx: TenantContext, locationId: string): Promise<MergeDuplicatesResponse> {
    return this.repo.mergeDuplicates(ctx, locationId);
  }

  async deleteDish(ctx: TenantContext, locationId: string, id: string) {
    if (!(await this.repo.deleteDish(ctx, locationId, id)))
      throw new NotFoundException({ code: 'DISH_NOT_FOUND' });
  }

  async menus(ctx: TenantContext, locationId: string): Promise<MenuCardSummary[]> {
    return (await this.repo.menus(ctx, locationId)).map((m) => ({
      id: m.id,
      name: m.name,
      from: m.fromTime,
      until: m.untilTime,
      startsOn: m.startsOn,
      endsOn: m.endsOn,
      published: m._count.versions > 0,
    }));
  }

  async createMenu(ctx: TenantContext, locationId: string, input: MenuCardInput) {
    await this.repo.createMenu(ctx, locationId, input);
    return this.menus(ctx, locationId);
  }

  async copyMenu(ctx: TenantContext, locationId: string, menuId: string, input: MenuCardInput) {
    if (!(await this.repo.copyMenu(ctx, locationId, menuId, input)))
      throw new NotFoundException({ code: 'MENU_NOT_FOUND' });
    return this.menus(ctx, locationId);
  }

  async updateMenu(ctx: TenantContext, locationId: string, menuId: string, input: MenuCardInput) {
    if (!(await this.repo.updateMenu(ctx, locationId, menuId, input)))
      throw new NotFoundException({ code: 'MENU_NOT_FOUND' });
    return this.menus(ctx, locationId);
  }

  /** Only a card never published: its versions are what orders were judged from. */
  async deleteMenu(ctx: TenantContext, locationId: string, menuId: string) {
    const menus = await this.menus(ctx, locationId);
    const card = menus.find((m) => m.id === menuId);
    if (!card) throw new NotFoundException({ code: 'MENU_NOT_FOUND' });
    if (card.published) throw new ConflictException({ code: 'MENU_PUBLISHED' });
    if (menus.length === 1) throw new ConflictException({ code: 'MENU_LAST' });
    await this.repo.deleteMenu(ctx, menuId);
    return this.menus(ctx, locationId);
  }

  private async requireMenu(ctx: TenantContext, locationId: string, menuId?: string) {
    const found = await this.repo.menu(ctx, locationId, menuId);
    if (!found) throw new NotFoundException({ code: 'MENU_NOT_FOUND' });
    return found;
  }

  async menu(ctx: TenantContext, locationId: string, menuId?: string): Promise<MenuDraftResponse> {
    const { menu, dishIds, versions } = await this.requireMenu(ctx, locationId, menuId);
    const draft = await this.repo.draftSnapshot(ctx, locationId, dishIds);
    const confirmed = new Map(
      (await this.repo.ingredients(ctx)).map((i) => [i.id, i.absentConfirmed]),
    );
    const summaries = versions.map(summary);
    const published = versions.find((v) => v.status === 'PUBLISHED');
    return {
      menuId: menu.id,
      name: menu.name,
      dishIds,
      changed: !published || canonical(published.snapshot) !== canonical(draft),
      published: published ? summary(published) : null,
      versions: summaries,
      warnings: publishWarnings(draft.dishes.en, confirmed),
    };
  }

  async setMenuItems(ctx: TenantContext, locationId: string, dishIds: string[], menuId?: string) {
    const unique = [...new Set(dishIds)];
    const own = new Map((await this.repo.dishes(ctx, locationId)).map((d) => [d.id, d]));
    if (unique.some((id) => !own.has(id)))
      throw new BadRequestException({ code: 'DISH_NOT_FOUND' });
    // A drink has no recipe to judge, so it never goes on an allergen menu.
    if (unique.some((id) => own.get(id)!.drink))
      throw new BadRequestException({ code: 'DRINK_NOT_ON_MENU' });
    const { menu } = await this.requireMenu(ctx, locationId, menuId);
    await this.repo.setMenuItems(ctx, locationId, menu.id, unique);
    return this.menu(ctx, locationId, menu.id);
  }

  async publish(ctx: TenantContext, locationId: string, userId: string, menuId?: string) {
    const { menu, dishIds } = await this.requireMenu(ctx, locationId, menuId);
    if (dishIds.length === 0) throw new BadRequestException({ code: 'MENU_EMPTY' });
    const snapshot = await this.repo.draftSnapshot(ctx, locationId, dishIds);
    await this.repo.publish(ctx, locationId, menu.id, snapshot, userId);
    return this.menu(ctx, locationId, menu.id);
  }

  private async requireAll(
    ctx: TenantContext,
    kind: 'ingredient' | 'equipment' | 'component',
    ids: string[],
  ) {
    const found = await this.repo.existing(ctx, kind, [...new Set(ids)]);
    if (ids.some((id) => !found.has(id)))
      throw new BadRequestException({ code: `UNKNOWN_${kind.toUpperCase()}` });
  }
}

/** JSON with sorted keys: Postgres jsonb does not keep key order. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}

function summary(v: {
  id: string;
  version: number;
  publishedAt: Date | null;
  snapshot: unknown;
}): MenuVersionSummary {
  return {
    id: v.id,
    version: v.version,
    publishedAt: (v.publishedAt ?? new Date(0)).toISOString(),
    dishCount: (v.snapshot as MenuSnapshot | null)?.dishes.en.length ?? 0,
  };
}
