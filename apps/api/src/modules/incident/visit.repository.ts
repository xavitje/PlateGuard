import { Injectable, NotFoundException } from '@nestjs/common';
import type { VisitDetail, VisitEvent, VisitPlate, VisitSummary } from '@plateguard/contracts';
import { allergenCard, type AssessInput } from '@plateguard/domain';
import { PrismaService } from '../../common/prisma.service.js';
import type { TenantContext } from '../auth/permissions.js';
import { summary, userNames } from './incident.repository.js';

const TIME_ZONE = 'Europe/Amsterdam';

/** Midnight in Amsterdam of a YYYY-MM-DD date, as a UTC instant. */
export function startOfDay(date: string): Date {
  const utc = new Date(`${date}T00:00:00Z`);
  // At 00:00 UTC it is 01:00 or 02:00 in Amsterdam: before any clock change of that day.
  const offset = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, timeZoneName: 'shortOffset' })
    .formatToParts(utc)
    .find((p) => p.type === 'timeZoneName')!
    .value.match(/GMT([+-]\d+)?/)![1];
  return new Date(utc.getTime() - Number(offset ?? 0) * 3600_000);
}

type GuestAllergyInput = {
  allergen?: string;
  ingredient?: { name: string };
  custom?: string;
  severity?: string;
};

/**
 * Looking back at a visit: every seat with its allergies, each flagged plate as judged then, and
 * every recorded step with who did it. Guest data older than 24 hours is anonymized first, so the
 * history never shows what should be gone.
 */
@Injectable()
export class VisitRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Anonymizes the guest data of every visit that ended over 24 hours ago, for all tenants. */
  async anonymize(): Promise<number> {
    const [row] = await this.prisma.system().$queryRaw<
      { n: number }[]
    >`SELECT anonymize_guest_data() AS n`;
    return row?.n ?? 0;
  }

  list(ctx: TenantContext, locationId: string, date: string): Promise<VisitSummary[]> {
    const next = new Date(`${date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const from = startOfDay(date);
    const to = startOfDay(next.toISOString().slice(0, 10));
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.visit.findMany({
        where: { locationId, openedAt: { gte: from, lt: to } },
        orderBy: { openedAt: 'asc' },
        include: {
          servicePoint: { select: { label: true } },
          _count: { select: { guests: true, plates: true } },
        },
      });
      const incidents = await tx.incident.groupBy({
        by: ['visitId'],
        where: { visitId: { in: rows.map((r) => r.id) } },
        _count: true,
      });
      const count = new Map(incidents.map((i) => [i.visitId, i._count]));
      return rows.map((v) => ({
        id: v.id,
        table: v.servicePoint.label,
        openedAt: v.openedAt.toISOString(),
        closedAt: v.closedAt?.toISOString() ?? null,
        guests: v._count.guests,
        plates: v._count.plates,
        incidents: count.get(v.id) ?? 0,
        anonymized: !!v.anonymizedAt,
      }));
    });
  }

  get(ctx: TenantContext, locationId: string, id: string): Promise<VisitDetail> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const v = await tx.visit.findFirst({
        where: { id, locationId },
        include: {
          servicePoint: { select: { label: true } },
          guests: {
            orderBy: { seat: 'asc' },
            include: { allergies: { include: { ingredient: { select: { name: true } } } } },
          },
          plates: {
            orderBy: { createdAt: 'asc' },
            include: {
              assessment: true,
              modifications: true,
              overrides: { orderBy: { at: 'desc' } },
            },
          },
        },
      });
      if (!v) throw new NotFoundException({ code: 'VISIT_NOT_FOUND' });
      const plateIds = v.plates.map((p) => p.id);
      const [events, incidents, dishes, versions, components] = await Promise.all([
        tx.auditEvent.findMany({
          where: { entityId: { in: [...v.guests.map((g) => g.id), ...plateIds] } },
          orderBy: { at: 'asc' },
        }),
        tx.incident.findMany({ where: { visitId: v.id }, orderBy: { reportedAt: 'asc' } }),
        tx.dish.findMany({
          where: { id: { in: v.plates.flatMap((p) => (p.dishId ? [p.dishId] : [])) } },
          select: { id: true, name: true },
        }),
        tx.menuVersion.findMany({
          where: {
            id: { in: v.plates.flatMap((p) => (p.menuVersionId ? [p.menuVersionId] : [])) },
          },
          select: { id: true, version: true },
        }),
        tx.component.findMany({
          where: {
            id: {
              in: v.plates.flatMap((p) =>
                p.modifications.flatMap((m) =>
                  m.substituteId ? [m.componentId, m.substituteId] : [m.componentId],
                ),
              ),
            },
          },
          select: { id: true, name: true },
        }),
      ]);
      const names = await userNames(tx, [
        ...events.map((e) => e.actorId),
        ...v.plates.flatMap((p) => p.overrides.map((o) => o.managerId)),
        ...incidents.map((i) => i.reportedById),
      ]);
      const dishName = new Map(dishes.map((d) => [d.id, d.name]));
      const version = new Map(versions.map((m) => [m.id, m.version]));
      // An ingredient swap names ingredients: couscous → gluten-free couscous.
      const swapped = await tx.ingredient.findMany({
        where: {
          id: {
            in: v.plates.flatMap((p) =>
              p.modifications.flatMap((m) =>
                m.ingredientId ? [m.ingredientId, m.substituteId ?? m.ingredientId] : [],
              ),
            ),
          },
        },
        select: { id: true, name: true },
      });
      const componentName = new Map([...components, ...swapped].map((c) => [c.id, c.name]));
      const eventsOf = (entityId: string): VisitEvent[] =>
        events
          .filter((e) => e.entityId === entityId)
          .map((e) => {
            const p = (e.payload ?? {}) as Record<string, unknown>;
            const text = [p.note, p.reason].find((x): x is string => typeof x === 'string' && !!x);
            return {
              at: e.at.toISOString(),
              type: e.type,
              by: e.actorId ? (names.get(e.actorId) ?? '') : null,
              ...(Array.isArray(p.allergies)
                ? {
                    allergies: (p.allergies as GuestAllergyInput[]).map((a) => ({
                      label: a.allergen ?? a.ingredient?.name ?? a.custom ?? '',
                      severity: a.severity ?? 'SEVERE',
                    })),
                  }
                : {}),
              ...(text ? { text } : {}),
            };
          });

      const plate = (p: (typeof v.plates)[number]): VisitPlate => {
        const input = p.assessment?.input as Partial<AssessInput> | undefined;
        const dish = input?.dish?.kind === 'dish' ? input.dish : null;
        const marks = dish ? allergenCard([dish])[0]!.marks : {};
        const o = p.overrides[0];
        return {
          id: p.id,
          dishName: (p.dishId && dishName.get(p.dishId)) || dish?.name || input?.dish?.name || '',
          course: p.course,
          status: p.status,
          orderedAt: p.createdAt.toISOString(),
          outcome: p.assessment?.outcome ?? 'UNKNOWN',
          menuVersion: p.menuVersionId ? (version.get(p.menuVersionId) ?? null) : null,
          allergens: Object.entries(marks).flatMap(([code, mark]) =>
            mark ? [{ code, mark }] : [],
          ),
          modifications: p.modifications.map((m) => ({
            action: m.action,
            component: componentName.get(m.ingredientId ?? m.componentId) ?? m.componentId,
            substitute: m.substituteId
              ? (componentName.get(m.substituteId) ?? m.substituteId)
              : null,
          })),
          waiterNote: p.waiterNote,
          rejectReason: p.rejectReason,
          override: o
            ? {
                by: names.get(o.managerId) ?? '',
                at: o.at.toISOString(),
                reason: o.reason,
                guestConsent: o.guestConsent,
              }
            : null,
          events: eventsOf(p.id),
        };
      };

      return {
        id: v.id,
        table: v.servicePoint.label,
        openedAt: v.openedAt.toISOString(),
        closedAt: v.closedAt?.toISOString() ?? null,
        guests: v.guests.length,
        plates: v.plates.length,
        incidents: incidents.length,
        anonymized: !!v.anonymizedAt,
        seats: v.guests.map((g) => ({
          seat: g.seat,
          noAllergy: g.noAllergy,
          allergies: g.allergies.map((a) => ({
            label: a.allergenCode ?? a.ingredient?.name ?? a.customLabel ?? '',
            severity: a.severity,
          })),
          events: eventsOf(g.id),
          plates: v.plates.filter((p) => p.guestId === g.id).map(plate),
        })),
        incidentList: incidents.map((i) => summary(i, names)),
      };
    });
  }
}
