import { Injectable } from '@nestjs/common';
import { CLOSED_KEEP_DAYS } from '@plateguard/contracts';
import { PrismaService } from '../../common/prisma.service.js';

/**
 * Stopping a restaurant (organization). Closing is at once: every sign-in, session, guest menu
 * and POS webhook looks its locations up through a filter on closed_at, so all of them stop.
 * Nothing is deleted then, so a mistake can be undone. CLOSED_KEEP_DAYS later purge() wipes the
 * staff's personal data and the POS keys. The allergy history (menus as published, assessments,
 * incidents, audit trail) stays: guest data in it is already anonymized after 24 hours.
 * shortcut: that history is kept without an end date, set one once the jurist names the term
 * (docs/juridisch-open-punten.md, "bewaartermijn incidenten na sluiting").
 */
/** The typed name against the real one: spaces around it and capitals don't count. */
export const sameName = (typed: string, name: string) =>
  typed.trim().toLocaleLowerCase('nl') === name.trim().toLocaleLowerCase('nl');

@Injectable()
export class ClosureRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The open restaurant's name, or null when it does not exist or is already closed. */
  async openName(organizationId: string): Promise<string | null> {
    const org = await this.prisma.system().organization.findFirst({
      where: { id: organizationId, closedAt: null },
      select: { name: true },
    });
    return org?.name ?? null;
  }

  async close(organizationId: string, now = new Date()): Promise<boolean> {
    const { count } = await this.prisma.system().organization.updateMany({
      where: { id: organizationId, closedAt: null },
      data: { closedAt: now },
    });
    return count > 0;
  }

  /** Only before the purge: after it the people and their PINs are gone. */
  async reopen(organizationId: string): Promise<boolean> {
    const { count } = await this.prisma.system().organization.updateMany({
      where: { id: organizationId, closedAt: { not: null }, purgedAt: null },
      data: { closedAt: null },
    });
    return count > 0;
  }

  /** Wipes what is due. Runs with the daily cron; returns how many restaurants it purged. */
  async purge(now = new Date()): Promise<number> {
    const db = this.prisma.system();
    const due = await db.organization.findMany({
      where: {
        closedAt: { lte: new Date(now.getTime() - CLOSED_KEEP_DAYS * 24 * 60 * 60 * 1000) },
        purgedAt: null,
      },
      select: { id: true },
    });
    for (const { id } of due) {
      await db.$transaction(async (tx) => {
        const roles = await tx.roleAssignment.findMany({
          where: { organizationId: id },
          select: { userId: true },
        });
        await tx.staffPin.deleteMany({ where: { location: { organizationId: id } } });
        await tx.roleAssignment.deleteMany({ where: { organizationId: id } });
        // Someone who also works elsewhere keeps their account; the rest is wiped. The id stays,
        // so the audit trail and incidents still hold together, now without a name.
        await tx.user.updateMany({
          where: {
            id: { in: [...new Set(roles.map((r) => r.userId))] },
            roles: { none: {} },
            platformAdmin: { is: null },
          },
          data: { name: '—', email: null, passwordHash: null, avatar: null },
        });
        await tx.integrationConnection.updateMany({
          where: { organizationId: id },
          data: { encryptedSecrets: null, status: 'DISABLED' },
        });
        await tx.webhookSubscription.updateMany({
          where: { organizationId: id },
          data: { active: false },
        });
        await tx.location.updateMany({ where: { organizationId: id }, data: { photo: null } });
        await tx.organization.update({ where: { id }, data: { purgedAt: now } });
      });
    }
    return due.length;
  }
}
