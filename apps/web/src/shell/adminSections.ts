import type { Permission } from '@plateguard/domain';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router';
import { useClient, useLocationId, useMe } from '../service/ServiceProvider';

export type AdminGroup = 'start' | 'menu' | 'restaurant' | 'till' | 'safety' | 'integrations';

export interface AdminSectionDef {
  slug: string;
  key: string;
  group: AdminGroup;
  permission?: Permission;
}

/**
 * The admin sections, in order. The sidebar and the strip on a phone show the groups; the
 * sections of the open group sit as tabs above the screen. Every section keeps its own address.
 */
export const ADMIN_SECTIONS: AdminSectionDef[] = [
  { slug: 'start', key: 'admin:nav.start', group: 'start', permission: 'menu.edit' },
  { slug: 'recipes', key: 'admin:nav.recipes', group: 'menu', permission: 'menu.edit' },
  { slug: 'menus', key: 'admin:nav.menus', group: 'menu', permission: 'menu.edit' },
  { slug: 'drinks', key: 'admin:nav.drinks', group: 'menu', permission: 'menu.edit' },
  { slug: 'layout', key: 'admin:nav.layout', group: 'menu', permission: 'menu.edit' },
  { slug: 'allergies', key: 'admin:nav.allergies', group: 'menu', permission: 'menu.edit' },
  {
    slug: 'restaurant',
    key: 'admin:nav.restaurant',
    group: 'restaurant',
    permission: 'org.locations.manage',
  },
  {
    slug: 'floor-plan',
    key: 'admin:nav.floorPlan',
    group: 'restaurant',
    permission: 'floorplan.edit',
  },
  { slug: 'staff', key: 'admin:nav.staff', group: 'restaurant', permission: 'staff.manage' },
  { slug: 'revenue', key: 'admin:nav.revenue', group: 'till', permission: 'dashboard.view' },
  { slug: 'dashboard', key: 'admin:nav.dashboard', group: 'safety', permission: 'dashboard.view' },
  { slug: 'incidents', key: 'admin:nav.incidents', group: 'safety', permission: 'incident.manage' },
  { slug: 'visits', key: 'admin:nav.visits', group: 'safety', permission: 'incident.manage' },
  {
    slug: 'integrations',
    key: 'admin:nav.integrations',
    group: 'integrations',
    permission: 'integrations.manage',
  },
  {
    slug: 'webhooks',
    key: 'admin:nav.webhooks',
    group: 'integrations',
    permission: 'webhooks.manage',
  },
];

export interface AdminNavGroup {
  group: AdminGroup;
  key: string;
  /** Where the group opens: its first section this user may see. */
  to: string;
  sections: AdminSectionDef[];
  active: boolean;
}

/**
 * The admin groups this user may open, each with the sections they may see. "Get started"
 * stays only until the first menu is published (or while someone is on it).
 */
export function useAdminNav(): { groups: AdminNavGroup[]; current?: AdminNavGroup } {
  const permissions = useMe().data?.locations[0]?.permissions ?? [];
  const { pathname } = useLocation();
  const client = useClient();
  const loc = useLocationId();
  const editsMenu = permissions.includes('menu.edit');
  // Same key as useAdmin('menuDraft'), so admin screens share this read.
  const draft = useQuery({
    queryKey: ['admin', 'menuDraft', loc],
    queryFn: () => client.admin.menuDraft(loc!),
    enabled: !!loc && editsMenu,
  }).data;
  const slug = pathname.split('/')[2] ?? '';
  const showStart = slug === 'start' || (!!draft && !draft.published);

  const visible = ADMIN_SECTIONS.filter(
    (s) =>
      (!s.permission || permissions.includes(s.permission)) && (s.group !== 'start' || showStart),
  );
  const groups: AdminNavGroup[] = [];
  for (const s of visible) {
    let g = groups.find((x) => x.group === s.group);
    if (!g) {
      g = {
        group: s.group,
        key: s.group === 'start' ? s.key : `admin:groups.${s.group}`,
        to: `/admin/${s.slug}`,
        sections: [],
        active: false,
      };
      groups.push(g);
    }
    g.sections.push(s);
    if (s.slug === slug) g.active = true;
  }
  return { groups, current: groups.find((g) => g.active) };
}
