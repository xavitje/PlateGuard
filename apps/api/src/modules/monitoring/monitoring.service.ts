import { Injectable } from '@nestjs/common';
import type { ClientError, PlatformMonitoring, UsageArea } from '@plateguard/contracts';
import { MonitoringRepository } from './monitoring.repository.js';

/** Site use and errors: counted as they happen, read by the platform dashboard. */
@Injectable()
export class MonitoringService {
  constructor(private readonly repo: MonitoringRepository) {}

  view(area: UsageArea, visit: boolean): Promise<void> {
    return this.repo.view(area, visit);
  }

  clientError(e: ClientError): Promise<void> {
    return this.repo.error({ source: 'client', ...e });
  }

  serverError(e: { area: string; message: string; detail?: string }): Promise<void> {
    return this.repo.error({ source: 'server', ...e });
  }

  overview(): Promise<PlatformMonitoring> {
    return this.repo.overview();
  }
}
