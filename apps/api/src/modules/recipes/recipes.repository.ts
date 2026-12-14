import { Injectable } from '@nestjs/common';
import type {
  ComponentInput,
  ComponentResponse,
  DishInput,
  DishResponse,
  EquipmentInput,
  EquipmentResponse,
  IngredientInput,
  IngredientResponse,
  MenuCardInput,
} from '@plateguard/contracts';
import { readAllergyOptions, type AllergyOptions, type MenuLayout } from '@plateguard/contracts';
import {
  audit,
  loadDishes,
  MENU_ORDER,
  Prisma,
  type TenantContext,
  type TenantTx,
} from '@plateguard/db';
import { normalizeLabel, vagueIngredient, type ResolvedDish } from '@plateguard/domain';
import { PrismaService } from '../../common/prisma.service.js';

/** What a published menu freezes: every dish on it, resolved, in each language. */
export interface MenuSnapshot {
  dishes: Record<'en' | 'nl', ResolvedDish[]>;
}

const vague = (i: { name: string; nameNl?: string | null }) =>
  !!(vagueIngredient(i.name) ?? vagueIngredient(i.nameNl ?? ''));

const sameSet = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Ingredients, equipment, components and dishes of one organization and location. */
@Injectable()
export class RecipesRepository {
  constructor(private readonly prisma: PrismaService) {}

  private tx<T>(ctx: TenantContext, fn: (tx: TenantTx) => Promise<T>) {
    return this.prisma.forTenant(ctx, fn);
  }

  // ── Allergens ──

  allergens(ctx: TenantContext, locale: string) {
    return this.tx(ctx, async (tx) => {
      // Conditions (coeliac disease, lactose intolerance) are for guests, never on an ingredient.
      const rows = await tx.allergen.findMany({
        where: { isCondition: false },
        include: { translations: { where: { locale: { in: [locale, 'en'] } } } },
        orderBy: { code: 'asc' },
      });
      return rows.map((a) => ({
        code: a.code,
        parent: a.parentCode,
        name:
          a.translations.find((t) => t.locale === locale)?.name ??
          a.translations.find((t) => t.locale === 'en')?.name ??
          a.code,
      }));
    });
  }

  // ── The waiters' allergy list ──

  allergyOptions(ctx: TenantContext, locationId: string): Promise<AllergyOptions> {
    return this.tx(ctx, async (tx) =>
      readAllergyOptions(
        (
          await tx.location.findUniqueOrThrow({
            where: { id: locationId },
            select: { allergyOptions: true },
          })
        ).allergyOptions,
      ),
    );
  }

  async saveMenuLayout(ctx: TenantContext, locationId: string, layout: MenuLayout | null) {
    await this.tx(ctx, (tx) =>
      tx.location.update({
        where: { id: locationId },
        data: { menuLayout: layout ?? Prisma.DbNull },
      }),
    );
    return layout;
  }

  saveAllergyOptions(
    ctx: TenantContext,
    locationId: string,
    options: AllergyOptions,
  ): Promise<AllergyOptions> {
    return this.tx(ctx, async (tx) => {
      await tx.location.update({ where: { id: locationId }, data: { allergyOptions: options } });
      await audit(tx, ctx, {
        locationId,
        type: 'location.allergy_options_set',
        entity: 'location',
        entityId: locationId,
        payload: options,
      });
      return options;
    });
  }

  // ── Ingredients ──

  ingredients(ctx: TenantContext): Promise<IngredientResponse[]> {
    return this.tx(ctx, async (tx) =>
      (
        await tx.ingredient.findMany({
          include: ingredientInclude,
          orderBy: { name: 'asc' },
        })
      ).map(toIngredient),
    );
  }

  saveIngredient(
    ctx: TenantContext,
    id: string | null,
    input: IngredientInput,
    userId: string,
  ): Promise<IngredientResponse | null> {
    return this.tx(ctx, async (tx) => {
      const before = id ? await tx.ingredient.findUnique({ where: { id } }) : null;
      if (id && !before) return null;
      // Verification belongs to these exact allergens: a change without a new check drops it.
      const unchanged =
        before &&
        sameSet(before.contains, input.contains) &&
        sameSet(before.mayContain, input.mayContain) &&
        sameSet(before.absentConfirmed, input.absentConfirmed);
      const verification = input.verified
        ? unchanged && before.verifiedAt
          ? {}
          : { verifiedAt: new Date(), verifiedById: userId, verifiedSource: 'manual' }
        : { verifiedAt: null, verifiedById: null, verifiedSource: null };
      const data = {
        name: input.name,
        nameNl: input.nameNl ?? null,
        synonyms: input.synonyms,
        contains: input.contains,
        mayContain: input.mayContain,
        absentConfirmed: input.absentConfirmed,
        supplier: input.supplier ?? null,
        brand: input.brand ?? null,
        articleNumber: input.articleNumber ?? null,
        ...verification,
      };
      const row = id
        ? await tx.ingredient.update({ where: { id }, data })
        : await tx.ingredient.create({ data: { ...data, organizationId: ctx.organizationId } });
      if (input.alternatives) {
        await tx.ingredientSubstitution.deleteMany({ where: { ingredientId: row.id } });
        await tx.ingredientSubstitution.createMany({
          data: input.alternatives.map((a) => ({
            organizationId: ctx.organizationId,
            ingredientId: row.id,
            ...a,
          })),
        });
      }
      // "Groenten" checked anyway: the owner's call, so the log says who made it and when.
      if ('verifiedAt' in verification && verification.verifiedAt && vague(input))
        await audit(tx, ctx, {
          locationId: null,
          type: 'ingredient.vague_verified',
          entity: 'ingredient',
          entityId: row.id,
          payload: { name: input.name, nameNl: input.nameNl ?? null, contains: input.contains },
        });
      return toIngredient(
        await tx.ingredient.findUniqueOrThrow({
          where: { id: row.id },
          include: ingredientInclude,
        }),
      );
    });
  }

  /**
   * Deletes an ingredient no component uses. Used: the components it is in, and nothing is
   * deleted. A guest allergy to it stays, as a typed-in allergy with its name.
   */
  deleteIngredient(
    ctx: TenantContext,
    id: string,
  ): Promise<{ deleted: boolean; usedIn: string[] } | null> {
    return this.tx(ctx, async (tx) => {
      const row = await tx.ingredient.findUnique({
        where: { id },
        include: { components: { include: { component: { select: { name: true } } } } },
      });
      if (!row) return null;
      if (row.components.length > 0)
        return { deleted: false, usedIn: row.components.map((c) => c.component.name) };
      // Both names, so staff in either language can read it.
      const label =
        row.nameNl && row.nameNl !== row.name ? `${row.nameNl} / ${row.name}` : row.name;
      // At every location: see migration 20261211000300.
      await tx.$queryRaw`SELECT keep_guest_allergies_of_ingredient(${id}::uuid, ${label}, ${normalizeLabel(label)})`;
      // As an alternative for another ingredient it simply stops being offered.
      await tx.ingredientSubstitution.deleteMany({ where: { replacementId: id } });
      await tx.ingredient.delete({ where: { id } });
      await audit(tx, ctx, {
        locationId: null,
        type: 'ingredient.deleted',
        entity: 'ingredient',
        entityId: id,
        payload: { name: row.name, nameNl: row.nameNl, contains: row.contains },
      });
      return { deleted: true, usedIn: [] };
    });
  }

  // ── Equipment ──

  equipment(ctx: TenantContext): Promise<EquipmentResponse[]> {
    return this.tx(ctx, (tx) =>
      tx.equipment.findMany({
        select: { id: true, name: true, allergens: true },
        orderBy: { name: 'asc' },
      }),
    );
  }

  saveEquipment(
    ctx: TenantContext,
    id: string | null,
    input: EquipmentInput,
  ): Promise<EquipmentResponse | null> {
    return this.tx(ctx, async (tx) => {
      const select = { id: true, name: true, allergens: true } as const;
      if (id) {
        if (!(await tx.equipment.findUnique({ where: { id } }))) return null;
        return tx.equipment.update({ where: { id }, data: input, select });
      }
      return tx.equipment.create({
        data: { ...input, organizationId: ctx.organizationId },
        select,
      });
    });
  }

  // ── Components ──

  components(ctx: TenantContext): Promise<ComponentResponse[]> {
    return this.tx(ctx, async (tx) =>
      (
        await tx.component.findMany({
          include: componentInclude,
          orderBy: { name: 'asc' },
        })
      ).map(toComponent),
    );
  }

  /** Parent → children, for the cycle check before saving. */
  componentGraph(ctx: TenantContext): Promise<Map<string, string[]>> {
    return this.tx(ctx, async (tx) => {
      const edges = await tx.componentChild.findMany({ select: { parentId: true, childId: true } });
      const graph = new Map<string, string[]>();
      for (const e of edges) graph.set(e.parentId, [...(graph.get(e.parentId) ?? []), e.childId]);
      return graph;
    });
  }

  /** Ids among these that belong to this organization (RLS hides the rest). */
  existing(
    ctx: TenantContext,
    kind: 'ingredient' | 'equipment' | 'component',
    ids: string[],
  ): Promise<Set<string>> {
    if (ids.length === 0) return Promise.resolve(new Set());
    return this.tx(ctx, async (tx) => {
      const where = { id: { in: ids } };
      const select = { id: true } as const;
      const rows =
        kind === 'ingredient'
          ? await tx.ingredient.findMany({ where, select })
          : kind === 'equipment'
            ? await tx.equipment.findMany({ where, select })
            : await tx.component.findMany({ where, select });
      return new Set(rows.map((r) => r.id));
    });
  }

  saveComponent(
    ctx: TenantContext,
    id: string | null,
    input: ComponentInput,
  ): Promise<ComponentResponse | null> {
    return this.tx(ctx, async (tx) => {
      const org = { organizationId: ctx.organizationId };
      const flags = {
        name: input.name,
        omittable: input.omittable,
        premixed: input.premixed,
        suitableForSevere: input.suitableForSevere,
      };
      let componentId: string;
      if (id) {
        if (!(await tx.component.findUnique({ where: { id } }))) return null;
        await tx.component.update({ where: { id }, data: flags });
        await Promise.all([
          tx.componentIngredient.deleteMany({ where: { componentId: id } }),
          tx.componentEquipment.deleteMany({ where: { componentId: id } }),
          tx.componentChild.deleteMany({ where: { parentId: id } }),
          tx.substitution.deleteMany({ where: { componentId: id } }),
          tx.componentTranslation.deleteMany({ where: { componentId: id } }),
        ]);
        componentId = id;
      } else {
        componentId = (await tx.component.create({ data: { ...flags, ...org } })).id;
      }
      await tx.componentIngredient.createMany({
        data: input.ingredientIds.map((ingredientId) => ({ ...org, componentId, ingredientId })),
      });
      await tx.componentEquipment.createMany({
        data: input.equipmentIds.map((equipmentId) => ({ ...org, componentId, equipmentId })),
      });
      await tx.componentChild.createMany({
        data: input.childIds.map((childId) => ({ ...org, parentId: componentId, childId })),
      });
      await tx.substitution.createMany({
        data: input.substitutions.map((s) => ({ ...org, componentId, ...s })),
      });
      await tx.componentTranslation.createMany({
        data: [
          { ...org, componentId, locale: 'en', name: input.name },
          ...(input.nameNl ? [{ ...org, componentId, locale: 'nl', name: input.nameNl }] : []),
        ],
      });
      return toComponent(
        await tx.component.findUniqueOrThrow({
          where: { id: componentId },
          include: componentInclude,
        }),
      );
    });
  }

  // ── Dishes ──

  dishes(ctx: TenantContext, locationId: string): Promise<DishResponse[]> {
    return this.tx(ctx, async (tx) =>
      (
        await tx.dish.findMany({
          where: { locationId, deletedAt: null },
          include: dishInclude,
          orderBy: [{ course: 'asc' }, { name: 'asc' }],
        })
      ).map(toDish),
    );
  }

  saveDish(
    ctx: TenantContext,
    locationId: string,
    id: string | null,
    input: DishInput,
  ): Promise<DishResponse | null> {
    return this.tx(ctx, async (tx) => {
      const data = {
        name: input.name,
        // A drink has no course: it goes to the bar whenever it is rung up.
        course: input.drink ? 0 : input.course,
        category: input.category?.trim() || null,
        subcategory: (input.category?.trim() && input.subcategory?.trim()) || null,
        priceCents: input.priceCents,
        vatRate: input.vatRate,
        ...(input.swapsOff ? { swapsOff: input.swapsOff } : {}),
        // Only a drink has allergens of its own; a dish's come from its recipe.
        contains: input.drink ? input.contains : [],
        mayContain: input.drink ? input.mayContain : [],
      };
      const checked = input.drink && input.allergensChecked;
      let dishId: string;
      if (id) {
        const old = await tx.dish.findFirst({ where: { id, locationId, deletedAt: null } });
        if (!old) return null;
        // A daily special stays one; only the drink flag moves a dish in or out of DRINK.
        const kind = input.drink ? 'DRINK' : old.kind === 'DRINK' ? 'MENU' : old.kind;
        // A new check, or allergens changed under an old one, is checked now.
        const same =
          sameSet(old.contains, data.contains) && sameSet(old.mayContain, data.mayContain);
        const allergensCheckedAt = checked ? (same && old.allergensCheckedAt) || new Date() : null;
        await tx.dish.update({ where: { id }, data: { ...data, kind, allergensCheckedAt } });
        await tx.dishComponent.deleteMany({ where: { dishId: id } });
        await tx.dishTranslation.deleteMany({ where: { dishId: id } });
        dishId = id;
      } else {
        dishId = (
          await tx.dish.create({
            data: {
              ...data,
              locationId,
              kind: input.drink ? 'DRINK' : 'MENU',
              allergensCheckedAt: checked ? new Date() : null,
            },
          })
        ).id;
      }
      await tx.dishComponent.createMany({
        data: input.componentIds.map((componentId, sortOrder) => ({
          dishId,
          componentId,
          locationId,
          sortOrder,
        })),
      });
      await tx.dishTranslation.createMany({
        data: [
          { dishId, locationId, locale: 'en', name: input.name },
          ...(input.nameNl ? [{ dishId, locationId, locale: 'nl', name: input.nameNl }] : []),
        ],
      });
      return toDish(
        await tx.dish.findUniqueOrThrow({ where: { id: dishId }, include: dishInclude }),
      );
    });
  }

  /**
   * Takes a dish out of Receptuur and out of every card's draft. The row stays (deleted_at):
   * orders, visits and incidents still name it, and a published card keeps serving it until the
   * next publish. False: no such dish here.
   */
  deleteDish(ctx: TenantContext, locationId: string, id: string): Promise<boolean> {
    return this.tx(ctx, async (tx) => {
      const { count } = await tx.dish.updateMany({
        where: { id, locationId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (!count) return false;
      await tx.menuItem.deleteMany({ where: { dishId: id } });
      await audit(tx, ctx, { locationId, type: 'dish.deleted', entity: 'dish', entityId: id });
      return true;
    });
  }

  /**
   * Cleans up after a menu was imported twice. Components with the same name, flags, ingredients
   * and parts are one: references move to the first, the rest go. Then dishes with the same name
   * and the same components are one: the others leave the cards for it and are deleted (kept for
   * history, like any deleted dish). Same name but another recipe is left alone and named, for
   * the owner to decide: merging those would change what a guest is told.
   */
  mergeDuplicates(ctx: TenantContext, locationId: string) {
    return this.tx(ctx, async (tx) => {
      const key = (s: string) => s.trim().toLocaleLowerCase();
      const comps = await tx.component.findMany({
        include: { ingredients: true, children: true },
        orderBy: { id: 'asc' },
      });
      const groups = new Map<string, string[]>();
      for (const c of comps) {
        const sig = [
          key(c.name),
          c.omittable,
          c.premixed,
          c.suitableForSevere,
          c.ingredients
            .map((i) => i.ingredientId)
            .sort()
            .join(),
          c.children
            .map((ch) => ch.childId)
            .sort()
            .join(),
        ].join('|');
        groups.set(sig, [...(groups.get(sig) ?? []), c.id]);
      }
      let components = 0;
      for (const [keep, ...drops] of groups.values())
        for (const drop of drops) {
          // shortcut: a component also used at a location this user cannot see stays.
          const hidden = await this.prisma.system().dishComponent.count({
            where: { componentId: drop, locationId: { notIn: ctx.locationIds } },
          });
          if (hidden) continue;
          for (const r of await tx.dishComponent.findMany({ where: { componentId: drop } })) {
            const has = await tx.dishComponent.count({
              where: { dishId: r.dishId, componentId: keep },
            });
            if (has)
              await tx.dishComponent.delete({
                where: { dishId_componentId: { dishId: r.dishId, componentId: drop } },
              });
            else
              await tx.dishComponent.update({
                where: { dishId_componentId: { dishId: r.dishId, componentId: drop } },
                data: { componentId: keep },
              });
          }
          for (const r of await tx.componentChild.findMany({ where: { childId: drop } })) {
            const has = await tx.componentChild.count({
              where: { parentId: r.parentId, childId: keep },
            });
            if (has || r.parentId === keep)
              await tx.componentChild.delete({
                where: { parentId_childId: { parentId: r.parentId, childId: drop } },
              });
            else
              await tx.componentChild.update({
                where: { parentId_childId: { parentId: r.parentId, childId: drop } },
                data: { childId: keep },
              });
          }
          for (const field of ['replacementId', 'componentId'] as const)
            for (const r of await tx.substitution.findMany({ where: { [field]: drop } })) {
              const moved = { ...r, [field]: keep };
              const has = await tx.substitution.count({
                where: { componentId: moved.componentId, replacementId: moved.replacementId },
              });
              if (has || moved.componentId === moved.replacementId)
                await tx.substitution.delete({ where: { id: r.id } });
              else await tx.substitution.update({ where: { id: r.id }, data: { [field]: keep } });
            }
          await tx.component.delete({ where: { id: drop } });
          await audit(tx, ctx, {
            locationId,
            type: 'component.merged',
            entity: 'component',
            entityId: drop,
            payload: { into: keep },
          });
          components++;
        }

      const dishes = await tx.dish.findMany({
        where: { locationId, deletedAt: null },
        include: { components: true, _count: { select: { menuItems: true } } },
        orderBy: { id: 'asc' },
      });
      const byName = new Map<string, typeof dishes>();
      for (const d of dishes) byName.set(key(d.name), [...(byName.get(key(d.name)) ?? []), d]);
      let merged = 0;
      const differing: string[] = [];
      for (const same of byName.values()) {
        if (same.length < 2) continue;
        const recipe = (d: (typeof dishes)[number]) =>
          d.components
            .map((c) => c.componentId)
            .sort()
            .join();
        if (new Set(same.map(recipe)).size > 1) {
          differing.push(same[0]!.name);
          continue;
        }
        // The one on the most cards stays.
        const [keep, ...drops] = [...same].sort((a, b) => b._count.menuItems - a._count.menuItems);
        for (const drop of drops) {
          for (const item of await tx.menuItem.findMany({ where: { dishId: drop.id } })) {
            const has = await tx.menuItem.count({
              where: { menuId: item.menuId, dishId: keep!.id },
            });
            if (has)
              await tx.menuItem.delete({
                where: { menuId_dishId: { menuId: item.menuId, dishId: drop.id } },
              });
            else
              await tx.menuItem.update({
                where: { menuId_dishId: { menuId: item.menuId, dishId: drop.id } },
                data: { dishId: keep!.id },
              });
          }
          await tx.dish.update({ where: { id: drop.id }, data: { deletedAt: new Date() } });
          await audit(tx, ctx, {
            locationId,
            type: 'dish.merged',
            entity: 'dish',
            entityId: drop.id,
            payload: { into: keep!.id },
          });
          merged++;
        }
      }
      return { dishes: merged, components, differing };
    });
  }

  // ── Menu ──

  /** The location's cards in order; the first one is created on first use. */
  menus(ctx: TenantContext, locationId: string) {
    return this.tx(ctx, async (tx) => {
      const list = () =>
        tx.menu.findMany({
          where: { locationId },
          orderBy: MENU_ORDER,
          include: { _count: { select: { versions: true } } },
        });
      const found = await list();
      if (found.length) return found;
      await tx.menu.create({ data: { locationId, name: 'Menu' } });
      return list();
    });
  }

  createMenu(ctx: TenantContext, locationId: string, input: MenuCardInput) {
    return this.tx(ctx, async (tx) => {
      const last = await tx.menu.aggregate({ where: { locationId }, _max: { sortOrder: true } });
      await tx.menu.create({
        data: {
          locationId,
          name: input.name,
          fromTime: input.from,
          untilTime: input.until,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          sortOrder: (last._max.sortOrder ?? 0) + 1,
        },
      });
    });
  }

  /**
   * A new card with the settings given and the same dishes as the source's draft, for next week's
   * card or another special. The dishes are the same records, so their checked allergens carry
   * over. False when the source is not this location's.
   */
  copyMenu(ctx: TenantContext, locationId: string, menuId: string, input: MenuCardInput) {
    return this.tx(ctx, async (tx) => {
      const source = await tx.menu.findFirst({
        where: { id: menuId, locationId },
        include: { items: true },
      });
      if (!source) return false;
      const last = await tx.menu.aggregate({ where: { locationId }, _max: { sortOrder: true } });
      await tx.menu.create({
        data: {
          locationId,
          name: input.name,
          fromTime: input.from,
          untilTime: input.until,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          sortOrder: (last._max.sortOrder ?? 0) + 1,
          items: {
            create: source.items.map((i) => ({
              dishId: i.dishId,
              locationId,
              sortOrder: i.sortOrder,
            })),
          },
        },
      });
      return true;
    });
  }

  /** False when the card is not this location's. */
  updateMenu(ctx: TenantContext, locationId: string, menuId: string, input: MenuCardInput) {
    return this.tx(ctx, async (tx) => {
      const { count } = await tx.menu.updateMany({
        where: { id: menuId, locationId },
        data: {
          name: input.name,
          fromTime: input.from,
          untilTime: input.until,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
        },
      });
      return count > 0;
    });
  }

  deleteMenu(ctx: TenantContext, menuId: string) {
    return this.tx(ctx, (tx) => tx.menu.delete({ where: { id: menuId } }));
  }

  /** One card with its draft and versions: the given one, or the first. Null: not this location's. */
  menu(ctx: TenantContext, locationId: string, menuId?: string) {
    return this.tx(ctx, async (tx) => {
      const menu = menuId
        ? await tx.menu.findFirst({ where: { id: menuId, locationId } })
        : ((await tx.menu.findFirst({
            where: { locationId },
            orderBy: MENU_ORDER,
          })) ?? (await tx.menu.create({ data: { locationId, name: 'Menu' } })));
      if (!menu) return null;
      const [items, versions] = await Promise.all([
        tx.menuItem.findMany({ where: { menuId: menu.id }, orderBy: { sortOrder: 'asc' } }),
        tx.menuVersion.findMany({
          where: { menuId: menu.id, status: { in: ['PUBLISHED', 'ARCHIVED'] } },
          orderBy: { version: 'desc' },
        }),
      ]);
      return { menu, dishIds: items.map((i) => i.dishId), versions };
    });
  }

  setMenuItems(ctx: TenantContext, locationId: string, menuId: string, dishIds: string[]) {
    return this.tx(ctx, async (tx) => {
      await tx.menuItem.deleteMany({ where: { menuId } });
      await tx.menuItem.createMany({
        data: dishIds.map((dishId, sortOrder) => ({ menuId, dishId, locationId, sortOrder })),
      });
    });
  }

  /** The draft as it would be published: resolved now, in both languages. */
  draftSnapshot(ctx: TenantContext, locationId: string, dishIds: string[]): Promise<MenuSnapshot> {
    return this.tx(ctx, async (tx) => ({
      dishes: {
        en: await loadDishes(tx, locationId, 'en', dishIds),
        nl: await loadDishes(tx, locationId, 'nl', dishIds),
      },
    }));
  }

  /** Freezes the snapshot as the next version; the previous published version is archived. */
  publish(
    ctx: TenantContext,
    locationId: string,
    menuId: string,
    snapshot: MenuSnapshot,
    userId: string,
  ) {
    return this.tx(ctx, async (tx) => {
      const last = await tx.menuVersion.findFirst({
        where: { menuId },
        orderBy: { version: 'desc' },
      });
      await tx.menuVersion.updateMany({
        where: { menuId, status: 'PUBLISHED' },
        data: { status: 'ARCHIVED' },
      });
      return tx.menuVersion.create({
        data: {
          menuId,
          locationId,
          version: (last?.version ?? 0) + 1,
          status: 'PUBLISHED',
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          publishedAt: new Date(),
          publishedBy: userId,
        },
      });
    });
  }
}

const componentInclude = {
  ingredients: true,
  equipment: true,
  children: true,
  substitutions: true,
  translations: { where: { locale: 'nl' } },
} satisfies Prisma.ComponentInclude;

const ingredientInclude = {
  _count: { select: { components: true } },
  alternatives: true,
} satisfies Prisma.IngredientInclude;

const dishInclude = {
  components: { orderBy: { sortOrder: 'asc' } },
  translations: { where: { locale: 'nl' } },
} satisfies Prisma.DishInclude;

function toIngredient(
  i: Prisma.IngredientGetPayload<{ include: typeof ingredientInclude }>,
): IngredientResponse {
  return {
    id: i.id,
    name: i.name,
    nameNl: i.nameNl,
    synonyms: i.synonyms,
    contains: i.contains,
    mayContain: i.mayContain,
    absentConfirmed: i.absentConfirmed,
    supplier: i.supplier,
    brand: i.brand,
    articleNumber: i.articleNumber,
    verifiedAt: i.verifiedAt?.toISOString() ?? null,
    verifiedSource: i.verifiedSource,
    usedIn: i._count.components,
    alternatives: i.alternatives.map((a) => ({
      replacementId: a.replacementId,
      suitableForSevere: a.suitableForSevere,
    })),
  };
}

function toComponent(
  c: Prisma.ComponentGetPayload<{ include: typeof componentInclude }>,
): ComponentResponse {
  return {
    id: c.id,
    name: c.name,
    nameNl: c.translations[0]?.name ?? null,
    omittable: c.omittable,
    premixed: c.premixed,
    suitableForSevere: c.suitableForSevere,
    ingredientIds: c.ingredients.map((i) => i.ingredientId),
    equipmentIds: c.equipment.map((e) => e.equipmentId),
    childIds: c.children.map((ch) => ch.childId),
    substitutions: c.substitutions.map((s) => ({
      replacementId: s.replacementId,
      suitableForSevere: s.suitableForSevere,
    })),
  };
}

function toDish(d: Prisma.DishGetPayload<{ include: typeof dishInclude }>): DishResponse {
  return {
    id: d.id,
    name: d.name,
    nameNl: d.translations[0]?.name ?? null,
    course: d.course,
    category: d.category,
    subcategory: d.subcategory,
    priceCents: d.priceCents,
    vatRate: d.vatRate,
    drink: d.kind === 'DRINK',
    contains: d.contains,
    mayContain: d.mayContain,
    allergensChecked: d.allergensCheckedAt !== null,
    componentIds: d.components.map((c) => c.componentId),
    swapsOff: d.swapsOff,
  };
}
