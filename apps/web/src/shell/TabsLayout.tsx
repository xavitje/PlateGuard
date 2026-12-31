import {
  createContext,
  useContext,
  type ComponentType,
  type ReactNode,
  type SVGProps,
} from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  AdminIcon,
  AlertsIcon,
  BarIcon,
  KitchenIcon,
  ProfileIcon,
  Shield,
  TablesIcon,
} from '../components/icons';
import { useAlerts, useMe, useSession } from '../service/ServiceProvider';
import { homeFor, workspaces } from './home';
import { useOnline } from '../offline';

interface Place {
  to: string;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  badge: number;
}

/**
 * The one frame around the whole app: service, alerts, profile and admin, with the places in one
 * green bar. Admin is a place in the app, not a separate site, so the way back is always the same
 * bar. Only the kitchen display opens full screen.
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
  const tabs: Place[] = [
    ...(serves ? [{ to: '/tables', label: t('tables:tab'), Icon: TablesIcon, badge: 0 }] : []),
    ...(places.includes('bar')
      ? [{ to: '/bar', label: t('tables:bar.tab'), Icon: BarIcon, badge: 0 }]
      : []),
    ...(places.includes('kitchen')
      ? [{ to: '/kitchen', label: t('kitchen:tab'), Icon: KitchenIcon, badge: 0 }]
      : []),
    ...(serves
      ? [{ to: '/alerts', label: t('alerts:tab'), Icon: AlertsIcon, badge: openAlerts }]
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
    <div className="app min-h-dvh bg-mist md:flex">
      {/* One bar for every size: a green rail on the left, on a phone at the bottom. */}
      <nav
        data-tour="nav"
        aria-label={t('common:mainNav')}
        className="on-green fixed inset-x-0 bottom-0 z-30 flex gap-0.5 bg-green p-1.5 pb-[max(env(safe-area-inset-bottom),6px)] md:sticky md:top-0 md:h-(--app-h) md:w-[104px] md:shrink-0 md:flex-col md:gap-1.5 md:overflow-y-auto md:px-2.5 md:py-5 print:hidden"
      >
        <Link
          to="/"
          aria-label="PlateGuard"
          className="mb-4 hidden place-items-center md:grid [@media(max-height:620px)]:md:hidden"
        >
          <Shield />
        </Link>
        {tabs.map(({ to, label, Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            data-tour={to === '/alerts' ? 'alerts' : undefined}
            className={({ isActive }) =>
              `relative flex min-h-[58px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[10px] text-xs leading-tight font-semibold no-underline transition-colors duration-150 md:min-h-[68px] md:flex-none md:gap-1.5 md:text-sm ${
                to === '/profile' ? 'md:mt-auto' : ''
              } ${
                isActive
                  ? 'bg-[#f5f0e6] text-[#13201b]'
                  : 'text-[#dfe9e2] hover:bg-green-hover active:bg-green-hover'
              }`
            }
          >
            <Icon width={24} height={24} className="shrink-0" />
            {label}
            {badge > 0 && (
              <span className="absolute top-[3px] left-[calc(50%+6px)] h-[22px] min-w-[22px] rounded-full bg-signal px-1.5 text-center text-[13px] leading-[22px] font-semibold text-on-signal md:top-[7px]">
                {badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <main className="min-w-0 flex-1 px-4 pt-[max(env(safe-area-inset-top),20px)] pb-[calc(env(safe-area-inset-bottom)+96px)] md:px-6 md:pb-8 lg:px-8 lg:pt-7 lg:pb-7">
        <PlatformBanner />
        <OfflineBanner />
        <Outlet />
      </main>
    </div>
  );
}

/** Set by the admin frame, which already shows the screen's name in its own header and tabs. */
export const InAdmin = createContext(false);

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
  const inAdmin = useContext(InAdmin);
  return (
    <header
      className={`mb-5 flex flex-wrap justify-between gap-x-6 gap-y-3 ${inAdmin ? 'items-start' : 'items-center'}`}
    >
      <div className="grid min-w-0 gap-1.5">
        {back}
        {inAdmin ? (
          <h2 className="sr-only">{title}</h2>
        ) : (
          <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">{title}</h1>
        )}
        {description && <p className="max-w-[72ch] text-soft">{description}</p>}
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
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-brand-soft px-4 py-2.5 text-sm text-brand-ink"
    >
      <span>{t('platform:viewing', { name: me.locations[0]?.name ?? '' })}</span>
      <button
        type="button"
        className="press min-h-11 rounded-[10px] bg-card px-3 font-semibold"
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
    <p role="status" className="mb-4 rounded-[10px] bg-amber/15 px-4 py-2.5 text-sm text-ink">
      {t('common:offline')}
    </p>
  );
}
