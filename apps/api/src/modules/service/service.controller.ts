import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  AlertsReadZ,
  AuditfileQueryZ,
  RevenueQueryZ,
  BarSaleZ,
  BillCorrectionZ,
  DrinkAddZ,
  PaymentInputZ,
  TillCloseZ,
  OrderCreateZ,
  SeatParamZ,
  SeatUpdateZ,
  type AlertsRead,
  type AuditfileQuery,
  type RevenueQuery,
  type BarSale,
  type BillCorrection,
  type DrinkAdd,
  type OrderCreate,
  type PaymentInput,
  type TillClose,
  type SeatUpdate,
} from '@plateguard/contracts';
import { z } from 'zod';
import type { Principal } from '@plateguard/domain';
import { ZodPipe } from '../../common/zod.pipe.js';
import {
  CurrentPrincipal,
  RequirePermission,
  Tenant,
  type TenantContext,
} from '../auth/permissions.js';
import { ServiceService } from './service.service.js';

const LocaleZ = z.enum(['en', 'nl']).catch('en');

/** The waiter's view of a location: floors and tables, the menu, seats, orders and alerts. */
@Controller('locations/:locationId')
export class ServiceController {
  constructor(private readonly service: ServiceService) {}

  @Get('floors')
  @RequirePermission('table.view')
  floors(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.service.floors(ctx, locationId);
  }

  @Get('menu')
  @RequirePermission('table.view')
  menu(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Query('locale', new ZodPipe(LocaleZ)) locale: string,
  ) {
    return this.service.getMenu(ctx, locationId, locale);
  }

  @Get('alerts')
  @RequirePermission('table.view')
  alerts(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Query('locale', new ZodPipe(LocaleZ)) locale: string,
    @CurrentPrincipal() user: Principal,
  ) {
    return this.service.alerts(ctx, locationId, locale, user.userId);
  }

  @Post('alerts/read')
  @RequirePermission('table.view')
  readAlerts(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Query('locale', new ZodPipe(LocaleZ)) locale: string,
    @CurrentPrincipal() user: Principal,
    @Body(new ZodPipe(AlertsReadZ)) body: AlertsRead,
  ) {
    return this.service.markAlertsRead(ctx, locationId, locale, user.userId, body.ids);
  }

  @Get('tables/:label')
  @RequirePermission('table.view')
  table(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
  ) {
    return this.service.table(ctx, locationId, label);
  }

  @Put('tables/:label/seats/:seat')
  @RequirePermission('guest.record')
  saveSeat(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
    @Param('seat', new ZodPipe(SeatParamZ)) seat: number,
    @Body(new ZodPipe(SeatUpdateZ)) body: SeatUpdate,
  ) {
    return this.service.saveSeat(ctx, locationId, label, seat, body, user.userId);
  }

  @Post('tables/:label/seats/:seat/orders')
  @RequirePermission('order.create')
  order(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
    @Param('seat', new ZodPipe(SeatParamZ)) seat: number,
    @Body(new ZodPipe(OrderCreateZ)) body: OrderCreate,
  ) {
    return this.service.order(
      ctx,
      locationId,
      label,
      seat,
      body.dishId,
      user.userId,
      body.note,
      body.choices,
    );
  }

  @Post('tables/:label/seats/:seat/drinks')
  @RequirePermission('order.create')
  addDrink(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
    @Param('seat', new ZodPipe(SeatParamZ)) seat: number,
    @Body(new ZodPipe(DrinkAddZ)) body: DrinkAdd,
  ) {
    return this.service.addDrink(ctx, locationId, label, seat, body.dishId, user.userId);
  }

  @Post('tables/:label/bill/corrections')
  @RequirePermission('order.create')
  correctBill(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
    @Body(new ZodPipe(BillCorrectionZ)) body: BillCorrection,
  ) {
    return this.service.correctBill(ctx, locationId, label, body, user.userId);
  }

  @Post('tables/:label/bill/payments')
  @RequirePermission('bill.pay')
  pay(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
    @Body(new ZodPipe(PaymentInputZ)) body: PaymentInput,
  ) {
    return this.service.pay(ctx, locationId, label, body, user.userId);
  }

  @Get('bar/queue')
  @RequirePermission('bar.sell')
  barQueue(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.service.barQueue(ctx, locationId);
  }

  @Post('bar/queue/:lineId/poured')
  @RequirePermission('bar.sell')
  pour(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Param('lineId', new ZodPipe(z.uuid())) lineId: string,
  ) {
    return this.service.pour(ctx, locationId, lineId, user.userId);
  }

  @Get('till/report')
  @RequirePermission('till.close')
  tillReport(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.service.tillReport(ctx, locationId);
  }

  @Post('till/close')
  @RequirePermission('till.close')
  closeDay(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(TillCloseZ)) body: TillClose,
  ) {
    return this.service.closeDay(ctx, locationId, body.countedCashCents, user.userId);
  }

  @Get('till/closes')
  @RequirePermission('till.close')
  tillCloses(@Tenant() ctx: TenantContext, @Param('locationId') locationId: string) {
    return this.service.tillCloses(ctx, locationId);
  }

  /** Turnover per day or month and per product, for the owner and managers. */
  @Get('till/revenue')
  @RequirePermission('dashboard.view')
  revenue(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Query(new ZodPipe(RevenueQueryZ)) q: RevenueQuery,
  ) {
    return this.service.revenue(ctx, locationId, q);
  }

  /** The Auditfile Afrekensystemen (XAA 3.2) for the tax office or the accountant. */
  @Get('till/auditfile')
  @RequirePermission('org.export')
  async auditfile(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Query(new ZodPipe(AuditfileQueryZ)) q: AuditfileQuery,
  ) {
    const xml = await this.service.auditfile(ctx, locationId, q);
    return new StreamableFile(Buffer.from(xml), {
      type: 'application/xml',
      disposition: `attachment; filename="auditfile-${q.from}-${q.to}.xml"`,
    });
  }

  @Post('bar/sales')
  @RequirePermission('bar.sell')
  sellAtBar(
    @Tenant() ctx: TenantContext,
    @CurrentPrincipal() user: Principal,
    @Param('locationId') locationId: string,
    @Body(new ZodPipe(BarSaleZ)) body: BarSale,
  ) {
    return this.service.sellAtBar(ctx, locationId, body, user.userId);
  }

  @Delete('tables/:label/orders/:plateId')
  @RequirePermission('order.create')
  cancelOrder(
    @Tenant() ctx: TenantContext,
    @Param('locationId') locationId: string,
    @Param('label') label: string,
    @Param('plateId', new ZodPipe(z.uuid())) plateId: string,
  ) {
    return this.service.cancelOrder(ctx, locationId, label, plateId);
  }
}
