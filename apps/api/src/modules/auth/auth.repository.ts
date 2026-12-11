import { Injectable } from '@nestjs/common';
import type { Principal, Role } from '@plateguard/domain';
import { hashPin, verifyPin } from '@plateguard/db';
import { PrismaService } from '../../common/prisma.service.js';
import { addStarterPlan } from '../setup/starter-plan.js';

export interface LocationRow {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
}

/**
 * Identity lookups happen before a tenant is known, so they use the system client. They read
 * only the user's own role assignments and the locations those grant.
 */
@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPrincipal(
    userId: string,
  ): Promise<(Principal & { name: string; locale: string }) | null> {
    const user = await this.prisma.system().user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    if (!user) return null;
    return {
      userId: user.id,
      name: user.name,
      locale: user.locale,
      grants: user.roles.map((r) => ({
        organizationId: r.organizationId,
        locationId: r.locationId,
        role: r.role as Role,
      })),
    };
  }

  /** Read apart from findPrincipal, which runs on every request: the picture can be 200 KB. */
  async avatarOf(userId: string): Promise<string> {
    const u = await this.prisma.system().user.findUnique({
      where: { id: userId },
      select: { avatar: true },
    });
    return u?.avatar ?? '';
  }

  /** Only ever the signed-in user's own row: the id comes from the session, never the request. */
  async setAvatar(userId: string, avatar: string): Promise<void> {
    await this.prisma.system().user.update({
      where: { id: userId },
      data: { avatar: avatar || null },
    });
  }

  /**
   * For a token of a platform admin acting as owner: the admin's email and the restaurant, as
   * long as the admin still exists and still acts as this user.
   */
  async openedByPlatform(
    adminId: string,
    userId: string,
    locationId: string,
  ): Promise<{ email: string; organizationId: string } | null> {
    const [admin, location] = await Promise.all([
      this.prisma.system().platformAdmin.findFirst({
        where: { id: adminId, userId },
        select: { email: true },
      }),
      this.findLocation(locationId),
    ]);
    return admin && location
      ? { email: admin.email, organizationId: location.organizationId }
      : null;
  }

  // Every lookup of a location skips a stopped restaurant (ClosureRepository): that is what
  // ends its sessions, sign-ins and platform opening at once.
  findLocation(id: string): Promise<LocationRow | null> {
    return this.prisma.system().location.findFirst({
      where: { id, organization: { closedAt: null } },
      select: { id: true, organizationId: true, name: true, slug: true },
    });
  }

  locationsOf(organizationIds: string[]): Promise<LocationRow[]> {
    return this.prisma.system().location.findMany({
      where: { organizationId: { in: organizationIds }, organization: { closedAt: null } },
      select: { id: true, organizationId: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
  }

  findLocationBySlug(slug: string): Promise<LocationRow | null> {
    return this.prisma.system().location.findFirst({
      where: { slug, organization: { closedAt: null } },
      select: { id: true, organizationId: true, name: true, slug: true },
    });
  }

  hasPins(locationId: string): Promise<boolean> {
    return this.prisma
      .system()
      .staffPin.count({ where: { locationId } })
      .then((n) => n > 0);
  }

  /** Everyone with a PIN on this one location, with their name to match the typed first name. */
  pins(locationId: string) {
    return this.prisma.system().staffPin.findMany({
      where: { locationId },
      select: {
        userId: true,
        locationId: true,
        pinHash: true,
        failedTries: true,
        user: { select: { name: true } },
      },
    });
  }

  pinMatches(pin: string, pinHash: string): Promise<boolean> {
    return verifyPin(pin, pinHash);
  }

  /**
   * Counts a try before the PIN is compared, in one statement, so parallel guesses each count.
   * Returns the tries including this one, or null when the PIN is already locked.
   */
  async reserveTry(userId: string, locationId: string, max: number): Promise<number | null> {
    const rows = await this.prisma.system().$queryRaw<{ failed_tries: number }[]>`
      UPDATE staff_pin SET failed_tries = failed_tries + 1
      WHERE user_id = ${userId}::uuid AND location_id = ${locationId}::uuid AND failed_tries < ${max}
      RETURNING failed_tries`;
    return rows[0]?.failed_tries ?? null;
  }

  /** Gives back a try counted for someone whose PIN was not the one typed (a same first name). */
  releaseTry(userId: string, locationId: string) {
    return this.prisma.system().$executeRaw`
      UPDATE staff_pin SET failed_tries = greatest(failed_tries - 1, 0)
      WHERE user_id = ${userId}::uuid AND location_id = ${locationId}::uuid`;
  }

  setFailedTries(userId: string, locationId: string, failedTries: number) {
    return this.prisma.system().staffPin.update({
      where: { userId_locationId: { userId, locationId } },
      data: { failedTries },
    });
  }

  emailTaken(email: string): Promise<boolean> {
    return this.prisma
      .system()
      .user.count({ where: { email } })
      .then((n) => n > 0);
  }

  /** The guest menu address for a new restaurant: a taken one gets a short number behind it. */
  async freeSlug(base: string): Promise<string> {
    let slug = base;
    for (let n = 2; await this.slugTaken(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  slugTaken(slug: string): Promise<boolean> {
    return this.prisma
      .system()
      .location.count({ where: { slug } })
      .then((n) => n > 0);
  }

  /**
   * A new organization (the free plan, unless the platform admin picks another) with one
   * location, and its owner with a PIN there. One transaction, so a failed step leaves nothing half made.
   */
  async createRestaurant(input: {
    restaurant: string;
    slug: string;
    name: string;
    email: string;
    pin: string;
    plan?: string;
    /** Set at self sign-up; a restaurant made by platform admin accepts on a signed offer. */
    terms?: string;
  }): Promise<{ userId: string; locationId: string; organizationId: string }> {
    const pinHash = await hashPin(input.pin);
    return this.prisma.system().$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: input.restaurant,
          plan: input.plan ?? 'free',
          ...(input.terms && { termsVersion: input.terms, termsAcceptedAt: new Date() }),
        },
      });
      const location = await tx.location.create({
        data: {
          organizationId: org.id,
          name: input.restaurant,
          slug: input.slug,
          defaultLocale: 'nl',
          kitchenLocale: 'nl',
        },
      });
      const user = await tx.user.create({
        data: { name: input.name, email: input.email, locale: 'nl' },
      });
      await tx.roleAssignment.create({
        data: { userId: user.id, organizationId: org.id, locationId: null, role: 'OWNER' },
      });
      await tx.staffPin.create({ data: { userId: user.id, locationId: location.id, pinHash } });
      await addStarterPlan(tx, location.id, location.defaultLocale);
      return { userId: user.id, locationId: location.id, organizationId: org.id };
    });
  }
}
