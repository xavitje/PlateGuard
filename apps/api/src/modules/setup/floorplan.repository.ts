import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AdminFloor, FloorInput, FloorLayout, TableInput } from '@plateguard/contracts';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../common/prisma.service.js';
import type { TenantContext } from '../auth/permissions.js';
import { addStarterPlan } from './starter-plan.js';

const round = (n: number) => Math.round(n * 10) / 10;

/** A table at the origin was never placed: the column defaults to 0. */
export const positionOf = (p: { x: number; y: number }) =>
  p.x === 0 && p.y === 0 ? null : { x: p.x, y: p.y };

/** A size set by hand, or null when the table takes its size from the seats. */
export const sizeOf = (p: { w: number | null; h: number | null }) =>
  p.w === null || p.h === null ? null : { w: p.w, h: p.h };

/**
 * Floors and the tables on them, with the rules that need the data in the same transaction. Tables are never deleted: past visits point at them, so a
 * removed table is only made inactive. Labels are unique among the active tables, because
 * waiters and the app address a table by its label.
 */
@Injectable()
export class FloorplanRepository {
  constructor(private readonly prisma: PrismaService) {}

  floors(ctx: TenantContext, locationId: string): Promise<AdminFloor[]> {
    return this.prisma.forTenant(ctx, async (tx) => {
      const [floors, points, open] = await Promise.all([
        tx.floor.findMany({ where: { locationId }, orderBy: { sortOrder: 'asc' } }),
        tx.servicePoint.findMany({ where: { locationId }, orderBy: { label: 'asc' } }),
        tx.visit.findMany({
          where: { locationId, closedAt: null },
          select: { servicePointId: true },
        }),
      ]);
      const inUse = new Set(open.map((v) => v.servicePointId));
      return floors.map((f) => ({
        id: f.id,
        name: f.name,
        hidden: f.hidden,
        tables: points
          .filter((p) => p.floorId === f.id)
          .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
          .map((p) => ({
            id: p.id,
            floorId: p.floorId,
            label: p.label,
            seats: p.seats,
            shape: p.shape,
            externalRef: p.externalRef,
            active: p.active,
            inUse: inUse.has(p.id),
            position: positionOf(p),
            size: sizeOf(p),
            rotation: p.rotation,
          })),
      }));
    });
  }

  async saveFloor(ctx: TenantContext, locationId: string, id: string | null, input: FloorInput) {
    await this.prisma.forTenant(ctx, async (tx) => {
      if (id) {
        const found = await tx.floor.updateMany({ where: { id, locationId }, data: input });
        if (found.count === 0) throw new NotFoundException({ code: 'FLOOR_NOT_FOUND' });
        return;
      }
      const last = await tx.floor.findFirst({
        where: { locationId },
        orderBy: { sortOrder: 'desc' },
      });
      await tx.floor.create({
        data: { ...input, locationId, sortOrder: (last?.sortOrder ?? -1) + 1 },
      });
    });
    return this.floors(ctx, locationId);
  }

  /** The starter floors and tables, for a location that has no tables yet. */
  async starter(ctx: TenantContext, locationId: string) {
    await this.prisma.forTenant(ctx, async (tx) => {
      const { defaultLocale } = await tx.location.findUniqueOrThrow({ where: { id: locationId } });
      if (!(await addStarterPlan(tx, locationId, defaultLocale)))
        throw new ConflictException({ code: 'TABLES_EXIST' });
    });
    return this.floors(ctx, locationId);
  }

  async orderFloors(ctx: TenantContext, locationId: string, floorIds: string[]) {
    await this.prisma.forTenant(ctx, async (tx) => {
      const all = await tx.floor.findMany({ where: { locationId }, select: { id: true } });
      const ids = new Set(all.map((f) => f.id));
      if (floorIds.length !== ids.size || floorIds.some((id) => !ids.has(id)))
        throw new BadRequestException({ code: 'FLOOR_ORDER_INCOMPLETE' });
      for (const [sortOrder, id] of floorIds.entries())
        await tx.floor.update({ where: { id }, data: { sortOrder } });
    });
    return this.floors(ctx, locationId);
  }

  /** Moves, sizes and turns tables on the drawing. Every table must stand on this floor. */
  async layout(ctx: TenantContext, locationId: string, floorId: string, input: FloorLayout) {
    await this.prisma.forTenant(ctx, async (tx) => {
      const ids = input.tables.map((t) => t.id);
      const found = await tx.servicePoint.count({
        where: { id: { in: ids }, locationId, floorId },
      });
      if (found !== new Set(ids).size)
        throw new BadRequestException({ code: 'TABLE_NOT_ON_FLOOR' });
      for (const t of input.tables)
        await tx.servicePoint.update({
          where: { id: t.id },
          data: {
            x: round(t.x),
            y: round(t.y),
            // Width and height are set together: a size with one side missing is no size.
            ...(t.w !== undefined || t.h !== undefined
              ? t.w == null || t.h == null
                ? { w: null, h: null }
                : { w: round(t.w), h: round(t.h) }
              : {}),
            ...(t.rotation !== undefined ? { rotation: Math.round(t.rotation) % 360 } : {}),
          },
        });
    });
    return this.floors(ctx, locationId);
  }

  async saveTable(ctx: TenantContext, locationId: string, id: string | null, input: TableInput) {
    await this.prisma.forTenant(ctx, async (tx) => {
      const floor = await tx.floor.findFirst({ where: { id: input.floorId, locationId } });
      if (!floor) throw new BadRequestException({ code: 'FLOOR_NOT_FOUND' });
      if (input.active) {
        const clash = await tx.servicePoint.findFirst({
          where: { locationId, label: input.label, active: true, ...(id ? { NOT: { id } } : {}) },
        });
        if (clash) throw new BadRequestException({ code: 'TABLE_LABEL_TAKEN' });
      }
      const data = {
        floorId: input.floorId,
        label: input.label,
        seats: input.seats,
        shape: input.shape,
        externalRef: input.externalRef ?? null,
        active: input.active,
      };
      if (!id) {
        await tx.servicePoint.create({
          data: { ...data, locationId, qrToken: randomBytes(12).toString('base64url') },
        });
        return;
      }
      const before = await tx.servicePoint.findFirst({ where: { id, locationId } });
      if (!before) throw new NotFoundException({ code: 'TABLE_NOT_FOUND' });
      const open = await tx.visit.findFirst({
        where: { servicePointId: id, closedAt: null },
        include: { guests: { select: { seat: true } } },
      });
      if (open) {
        // Guests are seated: keep their seats and the address the waiters are using.
        const highest = Math.max(0, ...open.guests.map((g) => g.seat));
        if (input.seats < highest || !input.active || input.label !== before.label)
          throw new BadRequestException({ code: 'TABLE_IN_USE' });
      }
      await tx.servicePoint.update({ where: { id }, data });
    });
    return this.floors(ctx, locationId);
  }
}
