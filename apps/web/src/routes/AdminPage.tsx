import { useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router';
import { ADMIN_SECTIONS, useAdminNav } from '../shell/adminSections';
import { InAdmin, PageHeader } from '../shell/TabsLayout';
import { segmentItem, segmentTrack } from '../components/segment';

/** Admin, inside the app frame: its groups as pills, the sections of the open group as tabs. */
export function AdminLayout() {
  const { t } = useTranslation();
  const { groups, current } = useAdminNav();
  const { pathname } = useLocation();
  const tabs = useRef<HTMLElement>(null);
  // Keep the current section in view in the sideways strip on a phone.
  useEffect(() => {
    tabs.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [pathname]);
  return (
    <InAdmin value={true}>
      <h1 className="mb-4 text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">
        {t('admin:title')}
      </h1>
      <nav aria-label={t('admin:title')} className={`${segmentTrack} mb-4`}>
        {groups.map((g) => (
          <Link
            key={g.group}
            to={g.to}
            aria-current={g.active ? 'page' : undefined}
            className={segmentItem(g.active)}
          >
            {t(g.key)}
          </Link>
        ))}
      </nav>
      {current && current.sections.length > 1 && (
        <nav
          ref={tabs}
          aria-label={t(current.key)}
          className="scroll-x -mx-4 mb-5 flex gap-6 border-b border-line px-4 md:mx-0 md:px-0"
        >
          {current.sections.map((s) => (
            <NavLink
              key={s.slug}
              to={`/admin/${s.slug}`}
              className={({ isActive }) =>
                `flex min-h-11 shrink-0 items-center border-b-[3px] font-semibold whitespace-nowrap no-underline ${
                  isActive
                    ? 'border-brand-ink text-ink'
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
    </InAdmin>
  );
}

export function AdminSection() {
  const { section } = useParams();
  const { t } = useTranslation();
  const current = ADMIN_SECTIONS.find((s) => s.slug === section) ?? ADMIN_SECTIONS[0]!;
  return <PageHeader title={t(current.key)} description={t('admin:comingSoon')} />;
}
