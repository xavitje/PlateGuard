import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { AlertResponse } from '@plateguard/contracts';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { useAlerts, useMarkAlertsRead } from '../service/ServiceProvider';
import { button, panel } from '../admin/ui';
import { Plate } from '../components/Plate';
import { segmentItem, segmentTrack } from '../components/segment';
import { PageHeader } from '../shell/TabsLayout';

const FILTERS = ['all', 'unread', 'stop', 'warn', 'unknown'] as const;
type Filter = (typeof FILTERS)[number];
const shows = (f: Filter, a: AlertResponse) =>
  f === 'all' ? true : f === 'unread' ? !a.read : a.kind === f;

/**
 * Everything that needs attention. An opened alert stays in the list, marked read, until the
 * plate is served or removed; only unread alerts count on the tab. Order alerts come only from dishes a guest with an allergy
 * actually ordered, never from the menu, and from plates the kitchen sent back, with its reason.
 */
export function AlertsPage() {
  const { t } = useTranslation();
  const { data: alerts = [], isError, isPending } = useAlerts();
  const markRead = useMarkAlertsRead();
  const [filter, setFilter] = useState<Filter>('all');
  const unread = alerts.filter((a) => !a.read).length;
  const shown = alerts.filter((a) => shows(filter, a));
  const list = (items: AlertResponse[]) => (
    <ul>
      {items.map((a) => (
        <li key={a.id}>
          <AlertRow alert={a} onOpen={() => !a.read && markRead.mutate([a.id])} />
        </li>
      ))}
    </ul>
  );
  const open = shown.filter((a) => !a.read);
  const viewed = shown.filter((a) => a.read);
  return (
    <>
      <PageHeader
        title={t('alerts:title')}
        actions={
          <button
            type="button"
            disabled={unread === 0 || markRead.isPending}
            onClick={() => markRead.mutate(undefined)}
            className={button}
          >
            {t('alerts:markAll')}
          </button>
        }
      />
      <div role="group" aria-label={t('alerts:filter')} className={`${segmentTrack} mb-5`}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={segmentItem(filter === f)}
          >
            {t(`alerts:filters.${f}`, {
              count: alerts.filter((a) => shows(f, a)).length,
            })}
          </button>
        ))}
      </div>
      {isError && (
        <p role="alert" className="mb-3 text-red">
          {t('common:loadError')}
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={`${panel} overflow-hidden`}>
          <div className="p-5">
            <h2 className="text-[22px] font-bold">{t('alerts:toView')}</h2>
            <p className="text-soft" aria-live="polite">
              {isPending
                ? t('common:loading')
                : t('alerts:counts', { open: alerts.length, unread })}
            </p>
          </div>
          {list(open)}
          {!isPending && open.length === 0 && (
            <div className="grid justify-items-center gap-3 px-6 pt-4 pb-10 text-center">
              <span className="plate size-[140px]!" aria-hidden="true" />
              {alerts.length > 0 && unread === 0 && (
                <p className="text-[22px] font-bold">{t('alerts:allViewed')}</p>
              )}
              <p className="text-soft">
                {alerts.length === 0
                  ? t('alerts:empty')
                  : unread === 0
                    ? t('alerts:allViewedHint')
                    : t('alerts:emptyFilter')}
              </p>
            </div>
          )}
        </section>
        {viewed.length > 0 && (
          <section className={`${panel} overflow-hidden`}>
            <h2 className="p-5 text-[22px] font-bold">{t('alerts:viewed')}</h2>
            {list(viewed)}
          </section>
        )}
      </div>
      <p className="mt-4 text-sm text-soft">{t('alerts:fromOrders')}</p>
    </>
  );
}

function AlertRow({ alert: a, onOpen }: { alert: AlertResponse; onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <Link
      to={`/tables/${a.table}?seat=${a.seat}`}
      onClick={onOpen}
      className="flex gap-4 border-t border-line px-5 py-5 text-ink no-underline hover:bg-hover"
    >
      <Plate n={a.seat} allergy />
      <span className="grid min-w-0 flex-1 gap-1.5">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <b className="text-[20px] font-bold">{t('tables:table', { label: a.table })}</b>
          <span className="sr-only">
            {a.read ? t('alerts:readLabel') : t('alerts:unreadLabel')}
          </span>
          <OutcomeBadge outcome={a.result.outcome} />
        </span>
        {a.rejected && (
          <b className="font-semibold text-red">
            {t('alerts:rejected', { reason: a.rejected.reason })}
          </b>
        )}
        <span>
          {t('alerts:ordered', { seat: a.seat, dish: a.dishName })}
          {a.result.modifications.length > 0 &&
            ` · ${a.result.modifications
              .map((m) =>
                m.action === 'SUBSTITUTE'
                  ? `${m.componentName} → ${m.substitute?.name}`
                  : `− ${m.componentName}`,
              )
              .join(', ')}`}
        </span>
      </span>
    </Link>
  );
}
