import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ErrorFilter } from './error.filter.js';
import { MonitoringRepository } from './monitoring.repository.js';
import { MonitoringService } from './monitoring.service.js';
import { TelemetryController } from './telemetry.controller.js';

@Module({
  controllers: [TelemetryController],
  providers: [
    MonitoringRepository,
    MonitoringService,
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
  exports: [MonitoringService],
})
export class MonitoringModule {}
