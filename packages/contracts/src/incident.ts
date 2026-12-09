import { z } from 'zod';

export const IncidentKindZ = z.enum(['REACTION', 'NEAR_MISS', 'OTHER']);
export type IncidentKind = z.infer<typeof IncidentKindZ>;
export const IncidentSeverityZ = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export type IncidentSeverity = z.infer<typeof IncidentSeverityZ>;

/** Reported from a table, optionally for one seat and one plate. */
export const IncidentReportZ = z.strictObject({
  seat: z.number().int().positive().max(50).optional(),
  plateId: z.uuid().optional(),
  kind: IncidentKindZ,
  severity: IncidentSeverityZ,
  description: z.string().trim().min(3).max(2000),
});
export type IncidentReport = z.infer<typeof IncidentReportZ>;

/** The manager's follow-up: cause and measure, and closing it when done. */
export const IncidentFollowUpZ = z.strictObject({
  cause: z.string().trim().max(2000),
  measure: z.string().trim().max(2000),
  close: z.boolean(),
});
export type IncidentFollowUp = z.infer<typeof IncidentFollowUpZ>;

export interface IncidentSummary {
  id: string;
  reportedAt: string;
  table: string;
  seat: number | null;
  kind: IncidentKind;
  severity: IncidentSeverity;
  status: 'OPEN' | 'CLOSED';
  dishName: string | null;
  reportedBy: string;
}

/** What was known when the incident was reported. Frozen: later changes do not alter it. */
export interface IncidentSnapshot {
  /** The seat's allergies as recorded then; codes, ingredients and own text, with severity. */
  allergies: { label: string; severity: string }[];
  plate: {
    dishName: string;
    status: string;
    course: number;
    orderedAt: string;
    outcome: string;
    /** The engine's reason codes and the menu version the plate was judged against. */
    reasons: unknown;
    engineVersion: string | null;
    menuVersionId: string | null;
    modifications: { action: string; component: string; substitute: string | null }[];
    rejectReason: string | null;
  } | null;
  checks: { kind: string; by: string; at: string }[];
  /** Every recorded step around this seat or plate, with who did it. */
  timeline: { at: string; type: string; by: string | null }[];
}

export interface IncidentDetail extends IncidentSummary {
  /** The visit the incident belongs to, for looking back at the whole visit. */
  visitId: string | null;
  description: string;
  cause: string | null;
  measure: string | null;
  closedAt: string | null;
  closedBy: string | null;
  snapshot: IncidentSnapshot;
}

export interface IncidentsResponse {
  incidents: IncidentSummary[];
}

/** One visit of a table on a day, for looking back. */
export interface VisitSummary {
  id: string;
  table: string;
  openedAt: string;
  closedAt: string | null;
  /** Seats with a guest record, and flagged plates. */
  guests: number;
  plates: number;
  incidents: number;
  /** Over 24 hours ago without an incident: the allergies and free texts are gone. */
  anonymized: boolean;
}

export interface VisitsResponse {
  visits: VisitSummary[];
}

/** One recorded step, from the audit trail. Allergies and text are empty once anonymized. */
export interface VisitEvent {
  at: string;
  type: string;
  by: string | null;
  allergies?: { label: string; severity: string }[];
  text?: string;
}

export interface VisitPlate {
  id: string;
  dishName: string;
  course: number;
  status: string;
  orderedAt: string;
  outcome: string;
  /** The published menu the plate was judged against. */
  menuVersion: number | null;
  /** The dish's allergens as the menu said at that moment (EU-14, as on the allergen card). */
  allergens: { code: string; mark: 'CONTAINS' | 'ON_REQUEST' | 'TRACES' | 'UNKNOWN' }[];
  modifications: { action: string; component: string; substitute: string | null }[];
  waiterNote: string | null;
  rejectReason: string | null;
  override: { by: string; at: string; reason: string; guestConsent: boolean } | null;
  events: VisitEvent[];
}

export interface VisitSeat {
  seat: number;
  noAllergy: boolean;
  /** As recorded now; empty after anonymization. */
  allergies: { label: string; severity: string }[];
  events: VisitEvent[];
  plates: VisitPlate[];
}

export interface VisitDetail extends VisitSummary {
  seats: VisitSeat[];
  incidentList: IncidentSummary[];
}
