import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  PlatformLoginZ,
  PlatformResetZ,
  type PlatformReset,
  PlatformCloseRestaurantZ,
  PlatformNewRestaurantZ,
  PlatformPlanZ,
  StaffInputZ,
  StaffPinZ,
  type PlatformCloseRestaurant,
  type PlatformLogin,
  type PlatformMe,
  type StaffInput,
} from '@plateguard/contracts';
import type { z } from 'zod';
import { ZodPipe } from '../../common/zod.pipe.js';
import { MonitoringService } from '../monitoring/monitoring.service.js';
import { CurrentPlatformAdmin, PlatformGuard } from './platform.guard.js';
import { PlatformService } from './platform.service.js';
import { RestaurantsService } from './restaurants.service.js';

type Admin = { id: string; email: string };
const uuid = new ParseUUIDPipe();

/** Platform administration: running PlateGuard itself, apart from every restaurant. */
@Controller('platform')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}

  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodPipe(PlatformLoginZ)) body: PlatformLogin) {
    return this.platform.login(body);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body(new ZodPipe(PlatformResetZ)) body: PlatformReset) {
    return this.platform.resetPassword(body);
  }

  @Get('me')
  @UseGuards(PlatformGuard)
  me(@CurrentPlatformAdmin() admin: Admin): PlatformMe {
    return { email: admin.email };
  }
}

/** Restaurants and their people, for the platform admin only. */
@Controller('platform')
@UseGuards(PlatformGuard)
export class PlatformRestaurantsController {
  constructor(
    private readonly restaurants: RestaurantsService,
    private readonly monitoring: MonitoringService,
  ) {}

  @Get('stats')
  stats() {
    return this.restaurants.stats();
  }

  /** Site use and errors, last 30 days. */
  @Get('monitoring')
  monitoringOverview() {
    return this.monitoring.overview();
  }

  @Get('restaurants')
  list() {
    return this.restaurants.list();
  }

  @Post('restaurants')
  @HttpCode(201)
  create(
    @CurrentPlatformAdmin() admin: Admin,
    @Body(new ZodPipe(PlatformNewRestaurantZ)) body: z.infer<typeof PlatformNewRestaurantZ>,
  ) {
    return this.restaurants.create(admin.email, body);
  }

  @Put('restaurants/:id/plan')
  setPlan(
    @CurrentPlatformAdmin() admin: Admin,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(PlatformPlanZ)) body: z.infer<typeof PlatformPlanZ>,
  ) {
    return this.restaurants.setPlan(admin.email, id, body.plan);
  }

  /** Removes a restaurant: its name typed again and a fresh authenticator code. */
  @Post('restaurants/:id/close')
  @HttpCode(200)
  close(
    @CurrentPlatformAdmin() admin: Admin,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(PlatformCloseRestaurantZ)) body: PlatformCloseRestaurant,
  ) {
    return this.restaurants.close(admin, id, body);
  }

  /** Undoes a removal, until the personal data is wiped. */
  @Post('restaurants/:id/reopen')
  @HttpCode(200)
  reopen(@CurrentPlatformAdmin() admin: Admin, @Param('id', uuid) id: string) {
    return this.restaurants.reopen(admin.email, id);
  }

  /** Opens the restaurant as its owner, for this admin, for two hours. */
  @Post('locations/:id/open')
  @HttpCode(200)
  open(@CurrentPlatformAdmin() admin: Admin, @Param('id', uuid) id: string) {
    return this.restaurants.open(admin, id);
  }

  @Get('locations/:id/staff')
  staff(@Param('id', uuid) id: string) {
    return this.restaurants.staffOf(id);
  }

  @Post('locations/:id/staff')
  addStaff(
    @CurrentPlatformAdmin() admin: Admin,
    @Param('id', uuid) id: string,
    @Body(new ZodPipe(StaffInputZ)) body: StaffInput,
  ) {
    return this.restaurants.addStaff(admin.email, id, body);
  }

  @Put('locations/:id/staff/:userId/pin')
  setPin(
    @CurrentPlatformAdmin() admin: Admin,
    @Param('id', uuid) id: string,
    @Param('userId', uuid) userId: string,
    @Body(new ZodPipe(StaffPinZ)) body: z.infer<typeof StaffPinZ>,
  ) {
    return this.restaurants.setPin(admin.email, id, userId, body.pin);
  }
}
