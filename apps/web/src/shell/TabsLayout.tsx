import { useState, type ComponentType, type ReactNode, type SVGProps } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  AdminIcon,
  AlertsIcon,
  BarIcon,
  ChevronLeft,
  KitchenIcon,
  Logo,
  ProfileIcon,
  TablesIcon,
} from '../components/icons';
import { Avatar } from '../components/Avatar';
import { useAlerts, useMe, useSession } from '../service/ServiceProvider';
import { useAdminNav } from './adminSections';
import { homeFor, workspaces } from './home';
import { useOnline } from '../offline';

interface Place {
  to: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  badge: number;
}

/**
 * The one frame around the whole app: service, alerts, profile and admin. On a phone or tablet
 * the places sit in a tab bar at the bottom; from a laptop up they sit in a sidebar, with the
 * admin sections listed under Admin. Admin is a place in the app, not a separate site, so the
 * way back is always the same tab or sidebar entry. Only the kitchen display opens full screen.
 */
export function TabsLayout() {
  const { t } = useTranslation();
  const { signedIn } = useSession();
  const { pathname } = useLocation();
  const me = useMe().data;
  const permissions = me?.locations[0]?.permissions ?? [];
  const places = workspaces(permissions);
  const serves = !me || places.includes('tables');
  const openAlerts = useAlerts(serves).data?.filter((a) => !a.read).length ?? 0;
  const inAdmin = pathname.startsWith('/admin');
  const tabs: Place[] = [
    ...(serves
      ? [
          { to: '/tables', label: t('tables:tab'), Icon: TablesIcon, badge: 0 },
          { to: '/alerts', label: t('alerts:tab'), Icon: AlertsIcon, badge: openAlerts },
        ]
      : []),
    ...(places.includes('bar')
      ? [{ to: '/bar', label: t('tables:bar.tab'), Icon: BarIcon, badge: 0 }]
      : []),
    ...(places.includes('kitchen')
      ? [{ to: '/kitchen', label: t('kitchen:tab'), Icon: KitchenIcon, badge: 0 }]
      : []),
    ...(places.includes('admin')
      ? [{ to: '/admin', label: t('admin:tab'), Icon: AdminIcon, badge: 0 }]
      : []),
    { to: '/profile', label: t('profile:tab'), Icon: ProfileIcon, badge: 0 },
  ];

  if (!signedIn) return <Navigate to="/login" replace />;
  // A cook has no tables: send them to their own screen instead of an error.
  if (me && !serves && (pathname.startsWith('/tables') || pathname.startsWith('/alerts'))) {
    const home = homeFor(permissions);
    return <Navigate to={home === '/tables' ? '/profile' : home} replace />;
  }

  return (
    <div className="min-h-dvh bg-mist lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      <Sidebar places={tabs.filter((p) => p.to !== '/profile')} />
      <main
        className={`mx-auto min-w-0 px-4 pt-[max(env(safe-area-inset-top),16px)] pb-[calc(env(safe-area-inset-bottom)+96px)] sm:px-6 lg:w-full lg:px-10 lg:pt-9 lg:pb-14 ${
          inAdmin ? 'max-w-[1240px]' : 'max-w-3xl lg:max-w-[880px]'
        }`}
      >
        <PlatformBanner />
        <OfflineBanner />
        <Outlet />
      </main>
      <nav
        data-tour="nav"
        aria-label={t('common:mainNav')}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[color-mix(in_srgb,var(--pg-mist)_82%,transparent)] pb-[max(env(safe-area-inset-bottom),10px)] backdrop-blur-xl backdrop-saturate-150 lg:hidden"
      >
        <ul
          className="mx-auto grid max-w-3xl px-2 pt-1.5"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map(({ to, label, Icon, badge }) => (
            <li key={to}>
              <NavLink
                to={to}
                data-tour={to === '/alerts' ? 'alerts' : undefined}
                className={({ isActive }) =>
                  `press relative grid min-h-[50px] justify-items-center gap-0.5 py-1 text-[11px] font-medium no-underline ${
                    isActive ? 'text-brand-ink' : 'text-soft'
                  }`
                }
              >
                <Icon width={24} height={24} />
                {label}
                {badge > 0 && (
                  <span className="absolute top-0 left-[calc(50%+6px)] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red px-1.5 text-[10.5px] font-bold text-white">
                    {badge}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

const sideLink = (active: boolean) =>
  `flex min-h-11 items-center gap-3 rounded-[11px] px-3 text-[14.5px] font-semibold no-underline transition-colors duration-150 ${
    active
      ? 'bg-brand-soft text-brand-ink'
      : 'text-soft hover:bg-mist hover:text-ink active:bg-mist'
  }`;

function Sidebar({ places }: { places: Place[] }) {
  const { t } = useTranslation();
  const me = useMe().data;
  const { pathname } = useLocation();

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-card px-3 pt-5 pb-3 lg:flex">
      <Link to="/" className="mb-5 flex items-center gap-2.5 px-2 text-ink no-underline">
        <Logo size={30} />
        <span className="text-[17px] font-bold tracking-[-0.035em]">
          Plate<span className="text-brand-ink">Guard</span>
        </span>
      </Link>
      {me?.locations[0] && (
        <p className="mx-1 mb-4 grid gap-0.5 rounded-[12px] bg-mist px-3.5 py-2.5 leading-tight">
          <span className="text-[11px] font-semibold tracking-[0.06em] text-soft uppercase">
            {t('admin:nav.restaurant')}
          </span>
          <strong className="truncate text-[14px] font-semibold">{me.locations[0].name}</strong>
        </p>
      )}

      <nav
        data-tour="nav"
        aria-label={t('common:mainNav')}
        className="grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto"
      >
        {places.map(({ to, label, Icon, badge }) =>
          to === '/admin' ? (
            <AdminGroup key={to} label={label} pathname={pathname} />
          ) : (
            <NavLink
              key={to}
              to={to}
              data-tour={to === '/alerts' ? 'alerts' : undefined}
              className={({ isActive }) => sideLink(isActive)}
            >
              <Icon width={20} height={20} className="shrink-0" />
              <span className="flex-1">{label}</span>
              {badge > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red px-1.5 text-[11px] font-bold text-white">
                  {badge}
                </span>
              )}
            </NavLink>
          ),
        )}
      </nav>

      <NavLink
        to="/profile"
        className={({ isActive }) =>
          `mt-2 flex min-h-14 items-center gap-3 rounded-[14px] border p-2 no-underline transition-colors duration-150 ${
            isActive
              ? 'border-transparent bg-brand-soft text-brand-ink'
              : 'border-line text-ink hover:bg-mist'
          }`
        }
      >
        <Avatar
          name={me?.user.name ?? ''}
          avatar={me?.user.avatar ?? ''}
          className="size-9 rounded-[11px] text-[12px]"
        />
        <span className="grid min-w-0 leading-tight">
          <span className="truncate text-[14px] font-semibold">
            {me?.user.name ?? t('profile:tab')}
          </span>
          <span className="text-[12.5px] text-soft">{t('profile:tab')}</span>
        </span>
      </NavLink>
    </aside>
  );
}

function AdminGroup({ label, pathname }: { label: string; pathname: string }) {
  const { t } = useTranslation();
  const { groups } = useAdminNav();
  const inAdmin = pathname.startsWith('/admin');
  // Open by default; a click on Admin folds it away, and that choice is kept.
  const [open, setOpen] = useState(() => localStorage.getItem(ADMIN_NAV_KEY) !== 'closed');
  const toggle = () => {
    localStorage.setItem(ADMIN_NAV_KEY, open ? 'closed' : 'open');
    setOpen(!open);
  };
  return (
    <div className="mt-4 grid gap-0.5 border-t border-line pt-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="admin-nav"
        onClick={toggle}
        className={`press flex min-h-11 w-full items-center gap-3 rounded-[11px] px-3 text-left text-[14.5px] font-semibold transition-colors duration-150 ${
          inAdmin && !open
            ? 'bg-brand-soft text-brand-ink'
            : inAdmin
              ? 'text-ink'
              : 'text-soft hover:bg-mist hover:text-ink'
        }`}
      >
        <AdminIcon width={20} height={20} className="shrink-0" />
        <span className="flex-1">{label}</span>
        <ChevronLeft
          width={16}
          height={16}
          aria-hidden
          className={`shrink-0 transition-transform duration-200 ${open ? '-rotate-90' : 'rotate-180'}`}
        />
      </button>
      {open && (
        <ul id="admin-nav" className="ml-[22px] grid gap-0.5 border-l border-line pl-2.5">
          {groups.map((g) => (
            <li key={g.group}>
              <Link
                to={g.to}
                aria-current={g.active ? 'page' : undefined}
                className={`flex min-h-9 items-center rounded-[9px] px-2.5 text-[13.5px] no-underline transition-colors duration-150 ${
                  g.active
                    ? 'bg-brand-soft font-semibold text-brand-ink'
                    : 'text-soft hover:bg-mist hover:text-ink'
                }`}
              >
                {t(g.key)}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ADMIN_NAV_KEY = 'pg.adminNav';

/** The title of a screen, with an optional line under it and actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-7">
      <div className="grid min-w-0 gap-1.5">
        {back}
        <h1 className="text-[28px] font-semibold tracking-[-0.03em] lg:text-[30px]">{title}</h1>
        {description && (
          <p className="max-w-[62ch] text-[15px] leading-relaxed text-soft">{description}</p>
        )}
      </div>
      {actions}
    </header>
  );
}

export function PageTitle({ children }: { children: string }) {
  return <PageHeader title={children} />;
}

/** While a platform admin works in a restaurant as its owner: say so, and the way back. */
export function PlatformBanner() {
  const { t } = useTranslation();
  const me = useMe().data;
  const navigate = useNavigate();
  if (!me?.platformAdmin) return null;
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-brand-soft px-4 py-2.5 text-[14px] text-brand-ink"
    >
      <span>{t('platform:viewing', { name: me.locations[0]?.name ?? '' })}</span>
      <button
        type="button"
        className="press min-h-10 rounded-[10px] bg-card px-3 font-semibold"
        // The platform screen ends the restaurant session: signing out here first would bounce to /login.
        onClick={() => navigate('/platform')}
      >
        {t('platform:backToPlatform')}
      </button>
    </div>
  );
}

/** Without internet: what still works, and what waits. */
function OfflineBanner() {
  const { t } = useTranslation();
  if (useOnline()) return null;
  return (
    <p role="status" className="mb-4 rounded-[12px] bg-amber/15 px-4 py-2.5 text-[14px] text-ink">
      {t('common:offline')}
    </p>
  );
}
