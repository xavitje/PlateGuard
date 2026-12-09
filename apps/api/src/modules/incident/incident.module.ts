import { Module } from '@nestjs/common';
import { IncidentController } from './incident.controller.js';
import { IncidentRepository } from './incident.repository.js';
import { IncidentService } from './incident.service.js';
import { AnonymizeController } from './anonymize.controller.js';
import { VisitRepository } from './visit.repository.js';

/**
 * Allergy incidents: the report with frozen facts, the follow-up, the PDF. Also looking back at
 * a visit, and the daily anonymization of guest data.
 */
@Module({
  controllers: [IncidentController, AnonymizeController],
  providers: [IncidentService, IncidentRepository, VisitRepository],
})
export class IncidentModule {}
