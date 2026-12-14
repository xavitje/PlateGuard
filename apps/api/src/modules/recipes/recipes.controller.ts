import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  AllergyOptionsZ,
  MenuLayoutZ,
  ComponentInputZ,
  DishInputZ,
  EquipmentInputZ,
  IngredientInputZ,
  MenuImportInputZ,
  MenuCardInputZ,
  MenuItemsZ,
  type AllergyOptions,
  type MenuLayout,
  type ComponentInput,
  type DishInput,
  type EquipmentInput,
  type IngredientInput,
  type MenuImportInput,
  type MenuCardInput,
  type MenuItems,
} from '@plateguard/contracts';
import type { Principal } from '@plateguard/domain';
import { z } from 'zod';
import { ZodPipe } from '../../common/zod.pipe.js';
import {
  CurrentPrincipal,
  RequirePermission,
  Tenant,
  type AuthedRequest,
  type TenantContext,
} from '../auth/permissions.js';
import { MenuImportService } from './menu-import.service.js';
import { RecipesService } from './recipes.service.js';

const IdPipe = new ZodPipe(z.uuid());
const OptionalIdPipe = new ZodPipe(z.uuid().optional());
const LocaleZ = z.enum(['en', 'nl']).catch('en');

/** The recipe database and the menu of a location. Everything here needs menu.edit at least. */
@Controller('locations/:locationId/admin')
@RequirePermission('menu.edit')
export class RecipesController {
  constructor(
    private readonly recipes: RecipesService,
    private readonly menuImport: MenuImportService,
  ) {}

  /** The waiters' allergy list: quick picks and the restaurant's own additions. */
  @Get('allergy-options')
  allergyOptions(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.recipes.allergyOptions(ctx, locationId);
  }

  @Put('allergy-options')
  saveAllergyOptions(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(AllergyOptionsZ)) body: AllergyOptions,
  ) {
    return this.recipes.saveAllergyOptions(ctx, locationId, body);
  }

  @Get('allergens')
  allergens(@Tenant() ctx: TenantContext, @Query('locale', new ZodPipe(LocaleZ)) locale: string) {
    return this.recipes.allergens(ctx, locale);
  }

  @Get('ingredients')
  ingredients(@Tenant() ctx: TenantContext) {
    return this.recipes.ingredients(ctx);
  }

  @Post('ingredients')
  createIngredient(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Req() req: AuthedRequest,
    @Body(new ZodPipe(IngredientInputZ)) body: IngredientInput,
  ) {
    return this.recipes.saveIngredient(ctx, user, req.location!, null, body);
  }

  @Put('ingredients/:id')
  updateIngredient(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Req() req: AuthedRequest,
    @Param('id', IdPipe) id: string,
    @Body(new ZodPipe(IngredientInputZ)) body: IngredientInput,
  ) {
    return this.recipes.saveIngredient(ctx, user, req.location!, id, body);
  }

  @Delete('ingredients/:id')
  @HttpCode(204)
  deleteIngredient(@Tenant() ctx: TenantContext, @Param('id', IdPipe) id: string) {
    return this.recipes.deleteIngredient(ctx, id);
  }

  @Get('equipment')
  equipment(@Tenant() ctx: TenantContext) {
    return this.recipes.equipment(ctx);
  }

  @Post('equipment')
  createEquipment(
    @Tenant() ctx: TenantContext,
    @Body(new ZodPipe(EquipmentInputZ)) body: EquipmentInput,
  ) {
    return this.recipes.saveEquipment(ctx, null, body);
  }

  @Put('equipment/:id')
  updateEquipment(
    @Tenant() ctx: TenantContext,
    @Param('id', IdPipe) id: string,
    @Body(new ZodPipe(EquipmentInputZ)) body: EquipmentInput,
  ) {
    return this.recipes.saveEquipment(ctx, id, body);
  }

  @Get('components')
  components(@Tenant() ctx: TenantContext) {
    return this.recipes.components(ctx);
  }

  @Post('components')
  createComponent(
    @Tenant() ctx: TenantContext,
    @Body(new ZodPipe(ComponentInputZ)) body: ComponentInput,
  ) {
    return this.recipes.saveComponent(ctx, null, body);
  }

  @Put('components/:id')
  updateComponent(
    @Tenant() ctx: TenantContext,
    @Param('id', IdPipe) id: string,
    @Body(new ZodPipe(ComponentInputZ)) body: ComponentInput,
  ) {
    return this.recipes.saveComponent(ctx, id, body);
  }

  @Get('dishes')
  dishes(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.recipes.dishes(ctx, locationId);
  }

  @Post('dishes')
  createDish(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(DishInputZ)) body: DishInput,
  ) {
    return this.recipes.saveDish(ctx, locationId, null, body);
  }

  @Put('dishes/:id')
  updateDish(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('id', IdPipe) id: string,
    @Body(new ZodPipe(DishInputZ)) body: DishInput,
  ) {
    return this.recipes.saveDish(ctx, locationId, id, body);
  }

  @Delete('dishes/:id')
  @HttpCode(204)
  deleteDish(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('id', IdPipe) id: string,
  ) {
    return this.recipes.deleteDish(ctx, locationId, id);
  }

  /** After a menu was imported twice: one of each identical dish and component. */
  @Post('dishes/merge-duplicates')
  mergeDuplicates(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.recipes.mergeDuplicates(ctx, locationId);
  }

  @Get('menus')
  menus(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.recipes.menus(ctx, locationId);
  }

  @Post('menus')
  createMenu(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(MenuCardInputZ)) body: MenuCardInput,
  ) {
    return this.recipes.createMenu(ctx, locationId, body);
  }

  /** A new card with the source's dishes, such as next week's card. */
  @Post('menus/:id/copy')
  copyMenu(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('id', IdPipe) id: string,
    @Body(new ZodPipe(MenuCardInputZ)) body: MenuCardInput,
  ) {
    return this.recipes.copyMenu(ctx, locationId, id, body);
  }

  @Put('menus/:id')
  updateMenu(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('id', IdPipe) id: string,
    @Body(new ZodPipe(MenuCardInputZ)) body: MenuCardInput,
  ) {
    return this.recipes.updateMenu(ctx, locationId, id, body);
  }

  @Delete('menus/:id')
  deleteMenu(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('id', IdPipe) id: string,
  ) {
    return this.recipes.deleteMenu(ctx, locationId, id);
  }

  /** ?menuId: one card; left out, the first card. */
  @Get('menu')
  menu(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Query('menuId', OptionalIdPipe) menuId?: string,
  ) {
    return this.recipes.menu(ctx, locationId, menuId);
  }

  @Put('menu/items')
  setMenuItems(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(MenuItemsZ)) body: MenuItems,
    @Query('menuId', OptionalIdPipe) menuId?: string,
  ) {
    return this.recipes.setMenuItems(ctx, locationId, body.dishIds, menuId);
  }

  /** How the order screens group and order the categories; no groups: the defaults again. */
  @Put('menu-layout')
  saveMenuLayout(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(MenuLayoutZ)) body: MenuLayout,
  ) {
    return this.recipes.saveMenuLayout(ctx, locationId, body);
  }

  /** Reads dishes from photos or a PDF of a menu. Saves nothing: the owner checks and imports. */
  @Post('menu/import')
  async importMenu(
    @Tenant() ctx: TenantContext,
    @Body(new ZodPipe(MenuImportInputZ)) body: MenuImportInput,
  ) {
    const codes = (await this.recipes.allergens(ctx, 'en')).map((a) => a.code);
    return this.menuImport.extract(body, codes);
  }

  /** Reads drinks from photos or a PDF of a drinks menu. Saves nothing either. */
  @Post('menu/import-drinks')
  importDrinks(@Body(new ZodPipe(MenuImportInputZ)) body: MenuImportInput) {
    return this.menuImport.extractDrinks(body);
  }

  @Post('menu/publish')
  @RequirePermission('menu.publish')
  publish(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Query('menuId', OptionalIdPipe) menuId?: string,
  ) {
    return this.recipes.publish(ctx, locationId, user.userId, menuId);
  }
}
