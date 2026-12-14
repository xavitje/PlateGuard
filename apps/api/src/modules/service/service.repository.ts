import { Injectable } from '@nestjs/common';
import { audit, type Prisma, type TenantContext, type TenantTx } from '@plateguard/db';
import {
  normalizeLabel,
  type Assessment,
  type Choice,
  type GuestAllergy,
  type Severity,
} from '@plateguard/domain';
import type { BarSale, PaymentInput } from '@plateguard/contracts';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../common/prisma.service.js';
import { queueAllergyTicket } from '../print/print-queue.js';
import {
  addLine,
  barQueue,
  billOfVisit,
  billView,
  closeDay,
  correctLine,
  pay,
  pour,
  sellAtBar,
  tillCloses,
  revenue,
  tillReport,
} from '../till/till.js';
import { positionOf, sizeOf } from '../setup/floorplan.repository.js';
import { auditfileData, auditfileXml } from '../till/auditfile.js';

/** Plates on their way to the guest: these are judged for alerts and shown in the kitchen. */
export const OPEN_PLATE_STATUSES = ['ASSESSED', 'IN_KITCHEN', 'CHECKED', 'PASS_CHECKED'] as const;
/** Plates a seat shows: everything except what was taken off the order. */
const SHOWN_PLATE_STATUSES = [...OPEN_PLATE_STATUSES, 'SERVED', 'REJECTED'] as const;

export type PlateStatus = (typeof SHOWN_PLATE_STATUSES)[number] | 'CANCELLED';

export interface OrderRow {
  id: string;
  dishId: string;
  outcome: Assessment['outcome'];
  menuVersionId: string | null;
  status: PlateStatus;
  rejectReason: string | null;
  waiterNote: string | null;
  choices: Choice[];
  /** A chef or manager approved the blocked plate. */
  override: { reason: string } | null;
  course: number;
  createdAt: Date;
  qrToken: string;
}

export interface SeatRow {
  guestId: string;
  seat: number;
  noAllergy: boolean;
  allergies: GuestAllergy[];
  orders: OrderRow[];
}

/** A POS order line, so the same line never becomes two plates. */
export interface PosLineRef {
  connectionId: string;
  externalId: string;
}

export interface TableRow {
  id: string;
  label: string;
  seats: number;
  shape: 'ROUND' | 'SQUARE' | 'RECT';
  floorId: string | null;
  position: { x: number; y: number } | null;
  size: { w: number; h: number } | null;
  rotation: number;
  visitId: string | null;
  bySeat: SeatRow[];
}

const guestInclude = {
  allergies: { include: { ingredient: { select: { id: true, name: true } } } },
  plates: {
    where: { status: { in: [...SHOWN_PLATE_STATUSES] } },
    include: {
      assessment: { select: { outcome: true, menuVersionId: true } },
      overrides: { select: { reason: true }, orderBy: { at: 'desc' }, take: 1 },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.GuestInclude;

type GuestWithData = Prisma.GuestGetPayload<{ include: typeof guestInclude }>;

function toSeat(g: GuestWithData): SeatRow {
  return {
    guestId: g.id,
    seat: g.seat,
    noAllergy: g.noAllergy,
    allergies: g.allergies.map((a): GuestAllergy => {
      const severity = a.severity as Severity;
      if (a.allergenCode) return { allergen: a.allergenCode, severity };
      if (a.ingredient) return { ingredient: a.ingredient, severity };
      return { custom: a.customLabel ?? '', severity };
    }),
    orders: g.plates.flatMap((p) =>
      p.dishId
        ? [
            {
              id: p.id,
              dishId: p.dishId,
              outcome: p.assessment?.outcome ?? 'UNKNOWN',
              menuVersionId: p.menuVersionId ?? p.assessment?.menuVersionId ?? null,
              status: p.status,
              rejectReason: p.rejectReason,
              waiterNote: p.waiterNote,
              choices: (p.choices as Choice[] | null) ?? [],
              override: p.overrides[0] ?? null,
              course: p.course,
              createdAt: p.createdAt,
              qrToken: p.qrToken,
            },
          ]
        : [],
    ),
  };
}

/** Every query runs through forTenant, so row-level security limits it to the location. */
@Injectable()
export class ServiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The alerts this person has opened here, by key. */
  readAlertKeys(ctx: TenantContext, locationId: string, userId: string): Promise<Set<string>> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.alertRead.findMany({
        where: { locationId, userId },
        select: { alertKey: true },
      });
      return new Set(rows.map((r) => r.alertKey));
    });
  }

  markAlertsRead(
    ctx: TenantContext,
    locationId: string,
    userId: string,
    keys: string[],
  ): Promise<unknown> {
    if (keys.length === 0) return Promise.resolve();
    return this.prisma.forTenant(ctx, (tx) =>
      tx.alertRead.createMany({
        data: keys.map((alertKey) => ({ userId, locationId, alertKey })),
        skipDuplicates: true,
      }),
    );
  }

  floors(ctx: TenantContext, locationId: string) {
    return this.prisma.forTenant(ctx, async (tx) => {
      const [floors, tables] = await Promise.all([
        tx.floor.findMany({
          where: { locationId, hidden: false },
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true },
        }),
        loadTables(tx, locationId),
      ]);
      return { floors, tables };
    });
  }

  table(ctx: TenantContext, locationId: string, label: string): Promise<TableRow | null> {
    return this.prisma.forTenant(
      ctx,
      async (tx) => (await loadTables(tx, locationId, label))[0] ?? null,
    );
  }

  /** Replaces a seat's allergies. Opens the visit and the guest on first use. */
  saveSeat(
    ctx: TenantContext,
    locationId: string,
    tableId: string,
    seat: number,
    input: { allergies: GuestAllergy[]; noAllergy: boolean },
    userId: string,
  ): Promise<void> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const guestId = await ensureGuest(tx, locationId, tableId, seat, userId);
      await tx.guestAllergy.deleteMany({ where: { guestId } });
      if (input.allergies.length > 0) {
        await tx.guestAllergy.createMany({
          data: input.allergies.map((a) => ({
            guestId,
            locationId,
            severity: a.severity ?? 'SEVERE',
            recordedById: userId,
            allergenCode: a.allergen ?? null,
            ingredientId: a.ingredient?.id ?? null,
            customLabel: a.custom?.trim() ?? null,
            customKey: a.custom !== undefined ? normalizeLabel(a.custom) : null,
          })),
        });
      }
      await tx.guest.update({
        where: { id: guestId },
        data: { noAllergy: input.allergies.length === 0 && input.noAllergy },
      });
      await audit(tx, ctx, {
        locationId,
        type: 'guest.allergies_recorded',
        entity: 'guest',
        entityId: guestId,
        payload: { allergies: input.allergies, noAllergy: input.noAllergy },
      });
    });
  }

  /** Stores the plate with the engine's decision and the changes for the ticket, in one transaction. */
  createOrder(
    ctx: TenantContext,
    locationId: string,
    tableId: string,
    seat: number,
    dish: { id: string; course: number; name: string; priceCents: number | null; vatRate: number },
    assessment: Assessment,
    input: unknown,
    userId: string,
    menuVersionId: string | null = null,
    ref?: PosLineRef,
    note?: string,
    choices: Choice[] = [],
  ): Promise<string | null> {
    return this.prisma.forTenant(ctx, async (tx) => {
      if (ref) {
        const seen = await tx.externalRef.findUnique({
          where: {
            connectionId_externalType_externalId: {
              connectionId: ref.connectionId,
              externalType: 'pos.line',
              externalId: ref.externalId,
            },
          },
        });
        if (seen) return null;
      }
      const guestId = await ensureGuest(tx, locationId, tableId, seat, userId);
      const guest = await tx.guest.findUniqueOrThrow({ where: { id: guestId } });
      const plate = await tx.plateOrder.create({
        data: {
          locationId,
          visitId: guest.visitId,
          guestId,
          dishId: dish.id,
          menuVersionId,
          course: dish.course,
          status: 'ASSESSED',
          qrToken: randomBytes(12).toString('base64url'),
          waiterNote: note || null,
          ...(choices.length > 0 ? { choices: choices as unknown as Prisma.InputJsonValue } : {}),
        },
      });
      await tx.assessment.create({
        data: {
          plateId: plate.id,
          locationId,
          outcome: assessment.outcome,
          reasons: assessment.reasons as unknown as Prisma.InputJsonValue,
          input: input as Prisma.InputJsonValue,
          engineVersion: assessment.engineVersion,
          menuVersionId,
          inputHash: assessment.inputHash,
        },
      });
      if (assessment.modifications.length > 0) {
        await tx.plateModification.createMany({
          data: assessment.modifications.map((m) => ({
            plateId: plate.id,
            locationId,
            componentId: m.componentId,
            action: m.action,
            substituteId: m.substitute?.id ?? null,
            ingredientId: m.ingredientId ?? null,
            reasonAllergens: [...m.reasonAllergens, ...m.reasonIngredients],
          })),
        });
      }
      // The unique key on the ref makes a second, concurrent attempt fail as a whole.
      if (ref)
        await tx.externalRef.create({
          data: {
            connectionId: ref.connectionId,
            locationId,
            externalType: 'pos.line',
            externalId: ref.externalId,
            plateId: plate.id,
          },
        });
      await queueAllergyTicket(tx, locationId, guestId, plate.id);
      // With a linked POS the money stays in the POS; otherwise the plate goes on our bill.
      if (!ref) {
        const point = await tx.servicePoint.findUniqueOrThrow({ where: { id: tableId } });
        const billId = await billOfVisit(tx, locationId, guest.visitId, point.label, userId);
        await addLine(tx, {
          billId,
          locationId,
          dishId: dish.id,
          // shortcut: the base name, not the location's language; add translations with receipts.
          name: dish.name,
          unitCents: dish.priceCents ?? 0,
          vatRate: dish.vatRate,
          seat,
          userId,
        });
      }
      await audit(tx, ctx, {
        locationId,
        type: 'order.created',
        entity: 'plate',
        entityId: plate.id,
        payload: {
          dishId: dish.id,
          outcome: assessment.outcome,
          inputHash: assessment.inputHash,
          ...(note ? { note } : {}),
          ...(choices.length > 0 ? { choices } : {}),
          ...(ref ? { source: 'pos', externalId: ref.externalId } : {}),
        },
      });
      return plate.id;
    });
  }

  /** A drink on the bill for a seat; false when the dish is no drink of this location. */
  addDrink(
    ctx: TenantContext,
    locationId: string,
    tableId: string,
    seat: number,
    dishId: string,
    userId: string,
  ): Promise<boolean> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const dish = await tx.dish.findFirst({
        where: { id: dishId, locationId, kind: 'DRINK', deletedAt: null },
      });
      if (!dish) return false;
      const guestId = await ensureGuest(tx, locationId, tableId, seat, userId);
      const { visitId } = await tx.guest.findUniqueOrThrow({ where: { id: guestId } });
      const point = await tx.servicePoint.findUniqueOrThrow({ where: { id: tableId } });
      const billId = await billOfVisit(tx, locationId, visitId, point.label, userId);
      await addLine(tx, {
        billId,
        locationId,
        dishId,
        name: dish.name,
        unitCents: dish.priceCents ?? 0,
        vatRate: dish.vatRate,
        seat,
        userId,
      });
      return true;
    });
  }

  /** One drink off the bill of an open visit, with the reason. Plates come off by cancelling. */
  correctDrink(
    ctx: TenantContext,
    locationId: string,
    visitId: string,
    c: { dishId: string; seat: number | null; reason: string },
    userId: string,
  ): Promise<boolean> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const drink = await tx.dish.findFirst({ where: { id: c.dishId, locationId, kind: 'DRINK' } });
      return !!drink && correctLine(tx, { ...c, visitId, userId });
    });
  }

  /** Takes a plate off the order: before the kitchen checked it, or after it sent it back. */
  cancelOrder(ctx: TenantContext, locationId: string, plateId: string): Promise<boolean> {
    return this.transition(ctx, locationId, plateId, ['ASSESSED', 'REJECTED'], 'CANCELLED', {
      type: 'order.cancelled',
      after: async (tx) => {
        const p = await tx.plateOrder.findUniqueOrThrow({
          where: { id: plateId },
          include: { guest: { select: { seat: true } } },
        });
        if (p.dishId)
          await correctLine(tx, {
            visitId: p.visitId,
            dishId: p.dishId,
            seat: p.guest.seat,
            reason: 'order.cancelled',
            userId: ctx.userId!,
          });
      },
    });
  }

  /**
   * Moves a plate from one of the expected statuses to the next, with its audit event and, for
   * a check, the check record. False when the plate is not (or no longer) in an expected status,
   * so two devices acting at once cannot both win.
   */
  transition(
    ctx: TenantContext,
    locationId: string,
    plateId: string,
    from: PlateStatus[],
    to: PlateStatus,
    e: {
      type: string;
      payload?: Record<string, unknown>;
      check?: 'KITCHEN' | 'PASS';
      rejectReason?: string;
      /** Approving a blocked plate: stored as an override in the same transaction. */
      override?: { reason: string; guestConsent: boolean };
      /** More writes in the same transaction, once the status moved. */
      after?: (tx: TenantTx) => Promise<void>;
    },
  ): Promise<boolean> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const { count } = await tx.plateOrder.updateMany({
        where: { id: plateId, locationId, status: { in: from } },
        data: {
          status: to,
          ...(e.rejectReason !== undefined
            ? { rejectReason: e.rejectReason, rejectedAt: new Date() }
            : {}),
        },
      });
      if (count !== 1) return false;
      if (e.override)
        await tx.override.create({
          data: { plateId, locationId, managerId: ctx.userId!, ...e.override },
        });
      if (e.check)
        await tx.plateCheck.create({
          data: {
            plateId,
            locationId,
            kind: e.check,
            byUserId: ctx.userId!,
            method: 'TAP',
          },
        });
      await audit(tx, ctx, {
        locationId,
        type: e.type,
        entity: 'plate',
        entityId: plateId,
        payload: { from, to, ...e.payload },
      });
      await e.after?.(tx);
      return true;
    });
  }

  passCheck(ctx: TenantContext, locationId: string): Promise<boolean> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const l = await tx.location.findUnique({ where: { id: locationId } });
      return l?.passCheck ?? false;
    });
  }

  /** Active kitchen printers of the location. */
  printers(ctx: TenantContext, locationId: string): Promise<number> {
    return this.prisma.forTenant(ctx, (tx) =>
      tx.integrationConnection.count({
        where: {
          locationId,
          kind: 'PRINTER',
          status: 'ACTIVE',
          capabilities: { has: 'print.ticket' },
        },
      }),
    );
  }

  /**
   * Till messages of the last two hours that PlateGuard could not handle (failed, or still
   * waiting after two minutes): their plates may be missing from the kitchen screen.
   */
  posTrouble(ctx: TenantContext, locationId: string): Promise<number> {
    const now = Date.now();
    return this.prisma.forTenant(ctx, (tx) =>
      tx.inboundEvent.count({
        where: {
          locationId,
          receivedAt: { gt: new Date(now - 2 * 3600_000) },
          OR: [
            { status: 'FAILED' },
            {
              status: { in: ['PENDING', 'PROCESSING'] },
              receivedAt: { lt: new Date(now - 2 * 60_000) },
            },
          ],
        },
      }),
    );
  }

  setPassCheck(ctx: TenantContext, locationId: string, passCheck: boolean): Promise<void> {
    return this.prisma.forTenant(ctx, async (tx) => {
      await tx.location.update({ where: { id: locationId }, data: { passCheck } });
      await audit(tx, ctx, {
        locationId,
        type: 'location.pass_check_set',
        entity: 'location',
        entityId: locationId,
        payload: { passCheck },
      });
    });
  }

  /** A payment on the open bill of a visit; see pay() in the till. */
  pay(ctx: TenantContext, visitId: string, input: PaymentInput, userId: string) {
    return this.prisma.forTenant(ctx, async (tx) => {
      const bill = await tx.bill.findUnique({ where: { visitId }, select: { id: true } });
      return bill ? pay(tx, { billId: bill.id, input, userId }) : ('NO_BILL' as const);
    });
  }

  revenue(ctx: TenantContext, locationId: string, q: { from: string; to: string }) {
    return this.prisma.forTenant(ctx, (tx) => revenue(tx, { locationId, ...q }));
  }

  /** The Auditfile Afrekensystemen of the days from..to; see till/auditfile.ts. */
  auditfile(
    ctx: TenantContext,
    locationId: string,
    q: { from: string; to: string; vatNumber: string },
  ) {
    return this.prisma.forTenant(ctx, async (tx) =>
      auditfileXml(await auditfileData(tx, { locationId, ...q })),
    );
  }

  /** A paid bar sale, as its receipt; see sellAtBar() in the till. */
  async sellAtBar(ctx: TenantContext, locationId: string, sale: BarSale, userId: string) {
    const sell = () =>
      this.prisma.forTenant(ctx, async (tx) => {
        const r = await sellAtBar(tx, { locationId, ...sale, userId });
        return typeof r === 'string' ? r : (await billView(tx, { id: r.billId }))!;
      });
    try {
      return await sell();
    } catch (e) {
      // The same offline sale sent twice at once: the other one booked it, so answer that bill.
      if (sale.clientRef && (e as { code?: string }).code === 'P2002') return sell();
      throw e;
    }
  }

  barQueue(ctx: TenantContext, locationId: string) {
    return this.prisma.forTenant(ctx, (tx) => barQueue(tx, locationId));
  }

  pour(ctx: TenantContext, locationId: string, lineId: string, userId: string) {
    return this.prisma.forTenant(ctx, (tx) => pour(tx, { locationId, lineId, userId }));
  }

  tillReport(ctx: TenantContext, locationId: string) {
    return this.prisma.forTenant(ctx, (tx) => tillReport(tx, locationId));
  }

  closeDay(ctx: TenantContext, locationId: string, countedCashCents: number, userId: string) {
    return this.prisma.forTenant(ctx, (tx) =>
      closeDay(tx, { locationId, countedCashCents, userId }),
    );
  }

  tillCloses(ctx: TenantContext, locationId: string) {
    return this.prisma.forTenant(ctx, (tx) => tillCloses(tx, locationId));
  }

  bill(ctx: TenantContext, visitId: string) {
    return this.prisma.forTenant(ctx, (tx) => billView(tx, { visitId }));
  }

  dishCourse(ctx: TenantContext, dishId: string) {
    return this.prisma.forTenant(ctx, (tx) =>
      tx.dish.findUnique({
        where: { id: dishId },
        select: { id: true, course: true, name: true, priceCents: true, vatRate: true },
      }),
    );
  }

  /** Ingredient ids that exist for this organization, to validate picked ingredient allergies. */
  knownIngredientIds(ctx: TenantContext, ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return Promise.resolve(new Set());
    return this.prisma.forTenant(ctx, async (tx) => {
      const rows = await tx.ingredient.findMany({
        where: { id: { in: ids } },
        select: { id: true },
      });
      return new Set(rows.map((r) => r.id));
    });
  }
}

async function loadTables(tx: TenantTx, locationId: string, label?: string): Promise<TableRow[]> {
  const points = await tx.servicePoint.findMany({
    where: { locationId, active: true, ...(label !== undefined ? { label } : {}) },
    include: {
      visits: {
        where: { closedAt: null },
        orderBy: { openedAt: 'desc' },
        take: 1,
        include: { guests: { include: guestInclude, orderBy: { seat: 'asc' } } },
      },
    },
  });
  return points
    .map((p) => {
      const visit = p.visits[0];
      return {
        id: p.id,
        label: p.label,
        seats: p.seats,
        shape: p.shape,
        floorId: p.floorId,
        position: positionOf(p),
        size: sizeOf(p),
        rotation: p.rotation,
        visitId: visit?.id ?? null,
        bySeat: visit?.guests.map(toSeat) ?? [],
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

async function ensureGuest(
  tx: TenantTx,
  locationId: string,
  servicePointId: string,
  seat: number,
  userId: string,
): Promise<string> {
  const open = await tx.visit.findFirst({
    where: { servicePointId, closedAt: null },
    orderBy: { openedAt: 'desc' },
  });
  const visit =
    open ?? (await tx.visit.create({ data: { locationId, servicePointId, openedById: userId } }));
  const guest = await tx.guest.upsert({
    where: { visitId_seat: { visitId: visit.id, seat } },
    update: {},
    create: { visitId: visit.id, locationId, seat },
  });
  return guest.id;
}
