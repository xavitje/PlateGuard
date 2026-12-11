import { useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router';
import { ADMIN_SECTIONS, useAdminNav } from '../shell/adminSections';
import { PageHeader } from '../shell/TabsLayout';

/**
 * Admin, inside the app frame. From a laptop up its groups sit in the sidebar under Admin; on a
 * phone or tablet they become a sticky strip at the top, with the app's tab bar still at the
 * bottom. The sections of the open group sit as tabs above the screen, on every size.
 */
export function AdminLayout() {
  const { t } = useTranslation();
  const { groups, current } = useAdminNav();
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  // Keep the current group in view in the sideways strip.
  useEffect(() => {
    nav.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [pathname]);
  return (
    <>
      <nav
        ref={nav}
        aria-label={t('admin:title')}
        className="scroll-x sticky top-0 z-20 -mx-4 -mt-[max(env(safe-area-inset-top),16px)] mb-4 flex gap-1 border-b border-line bg-[color-mix(in_srgb,var(--pg-mist)_86%,transparent)] px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 backdrop-blur-xl backdrop-saturate-150 sm:-mx-6 sm:px-6 lg:hidden"
      >
        {groups.map((g) => (
          <Link
            key={g.group}
            to={g.to}
            aria-current={g.active ? 'page' : undefined}
            className={`flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-[14.5px] whitespace-nowrap no-underline ${
              g.active ? 'bg-raised font-semibold text-ink shadow-sm' : 'text-soft active:bg-card'
            }`}
          >
            {t(g.key)}
          </Link>
        ))}
      </nav>
      {current && current.sections.length > 1 && (
        <nav
          aria-label={t(current.key)}
          className="scroll-x -mx-4 mb-5 flex gap-1 border-b border-line px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
        >
          {current.sections.map((s) => (
            <NavLink
              key={s.slug}
              to={`/admin/${s.slug}`}
              className={({ isActive }) =>
                `-mb-px flex min-h-11 shrink-0 items-center border-b-2 px-3 text-[14.5px] whitespace-nowrap no-underline ${
                  isActive
                    ? 'border-brand font-semibold text-ink'
                    : 'border-transparent text-soft hover:text-ink'
                }`
              }
            >
              {t(s.key)}
            </NavLink>
          ))}
        </nav>
      )}
      <Outlet />
    </>
  );
}

export function AdminSection() {
  const { section } = useParams();
  const { t } = useTranslation();
  const current = ADMIN_SECTIONS.find((s) => s.slug === section) ?? ADMIN_SECTIONS[0]!;
  return <PageHeader title={t(current.key)} description={t('admin:comingSoon')} />;
}
