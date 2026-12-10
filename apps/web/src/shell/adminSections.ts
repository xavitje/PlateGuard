import type { Permission } from '@plateguard/domain';

/** The admin sections, in the order they are shown in the sidebar and the strip on a phone. */
export const ADMIN_SECTIONS: { slug: string; key: string; permission?: Permission }[] = [
  { slug: 'start', key: 'admin:nav.start', permission: 'menu.edit' },
  { slug: 'restaurant', key: 'admin:nav.restaurant', permission: 'org.locations.manage' },
  { slug: 'recipes', key: 'admin:nav.recipes', permission: 'menu.edit' },
  { slug: 'menus', key: 'admin:nav.menus', permission: 'menu.edit' },
  { slug: 'allergies', key: 'admin:nav.allergies', permission: 'menu.edit' },
  { slug: 'floor-plan', key: 'admin:nav.floorPlan', permission: 'floorplan.edit' },
  { slug: 'staff', key: 'admin:nav.staff', permission: 'staff.manage' },
  { slug: 'integrations', key: 'admin:nav.integrations', permission: 'integrations.manage' },
  { slug: 'webhooks', key: 'admin:nav.webhooks', permission: 'webhooks.manage' },
  { slug: 'incidents', key: 'admin:nav.incidents', permission: 'incident.manage' },
  { slug: 'visits', key: 'admin:nav.visits', permission: 'incident.manage' },
  { slug: 'dashboard', key: 'admin:nav.dashboard', permission: 'dashboard.view' },
];
