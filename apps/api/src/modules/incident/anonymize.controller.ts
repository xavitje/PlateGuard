import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { IncidentService } from './incident.service.js';

const digest = (s: string) => createHash('sha256').update(s).digest();

/**
 * Daily run of the 24 hour anonymization of guest data (Vercel cron, see vercel.json). Vercel
 * sends "Authorization: Bearer $CRON_SECRET"; without CRON_SECRET set the route refuses.
 */
@Controller('cron')
export class AnonymizeController {
  constructor(private readonly incidents: IncidentService) {}

  @Get('anonymize')
  async anonymize(@Headers('authorization') auth?: string) {
    const secret = process.env.CRON_SECRET;
    if (!secret || !auth || !timingSafeEqual(digest(auth), digest(`Bearer ${secret}`)))
      throw new UnauthorizedException({ code: 'AUTH_REQUIRED' });
    return { visits: await this.incidents.anonymize() };
  }
}
