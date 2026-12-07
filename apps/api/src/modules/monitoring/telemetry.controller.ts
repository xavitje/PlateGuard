import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ClientErrorZ, UsageViewZ } from '@plateguard/contracts';
import type { z } from 'zod';
import { ZodPipe } from '../../common/zod.pipe.js';
import { MonitoringService } from './monitoring.service.js';

/**
 * Public: the browser reports a page seen and an error it hit. No sign-in, and nothing about
 * who: the area of the app, never the address, the user or the IP.
 */
@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly monitoring: MonitoringService) {}

  @Post('view')
  @HttpCode(204)
  async view(@Body(new ZodPipe(UsageViewZ)) body: z.infer<typeof UsageViewZ>): Promise<void> {
    await this.monitoring.view(body.area, body.visit);
  }

  @Post('error')
  @HttpCode(204)
  async error(@Body(new ZodPipe(ClientErrorZ)) body: z.output<typeof ClientErrorZ>): Promise<void> {
    await this.monitoring.clientError(body);
  }
}
