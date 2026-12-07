import type { MonitoringDay } from '@plateguard/contracts';
import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { SaveError } from '../admin/ui';
import { platformApi } from '../api/platform';
import { Tile } from './PlatformStats';

/** Use of the whole site and the errors it hit, last 30 days. Counts only, nothing personal. */
export function PlatformMonitoring() {
  const { t, i18n } = useTranslation();
  const q = useQuery({ queryKey: ['platform', 'monitoring'], queryFn: platformApi.monitoring });
  if (q.isError) return <SaveError error={q.error} />;
  const m = q.data;
  if (!m) return null;
  const sum = (days: MonitoringDay[], k: keyof Omit<MonitoringDay, 'day'>) =>
    days.reduce((n, d) => n + d[k], 0);
  const last7 = m.days.slice(-7);
  const date = (d: string) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString(i18n.language, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  const time = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const maxArea = Math.max(1, ...m.areas.map((a) => a.views));
  const area = (a: string) => t(`platform:monitoring.areas.${a}`, { defaultValue: a });

  return (
    <section className="mb-8">
      <h2 className="mb-1 text-[22px] font-bold tracking-[-0.02em]">
        {t('platform:monitoring.title')}
      </h2>
      <p className="mb-3 text-[13.5px] text-soft">{t('platform:monitoring.privacy')}</p>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label={t('platform:monitoring.visits')}
          value={sum(m.days, 'visits')}
          note={t('platform:monitoring.last7', { count: sum(last7, 'visits') })}
        />
        <Tile
          label={t('platform:monitoring.views')}
          value={sum(m.days, 'views')}
          note={t('platform:monitoring.last7', { count: sum(last7, 'views') })}
        />
        <Tile
          label={t('platform:monitoring.serverErrors')}
          value={sum(m.days, 'serverErrors')}
          note={t('platform:monitoring.last7', { count: sum(last7, 'serverErrors') })}
        />
        <Tile
          label={t('platform:monitoring.clientErrors')}
          value={sum(m.days, 'clientErrors')}
          note={t('platform:monitoring.last7', { count: sum(last7, 'clientErrors') })}
        />
      </div>

      <div className="mb-4 grid gap-3 lg:grid-cols-2">
        <Bars
          title={t('platform:monitoring.visitsPerDay')}
          days={m.days}
          value={(d) => d.visits}
          label={(d) =>
            `${date(d.day)}: ${t('platform:monitoring.visitsViews', { visits: d.visits, views: d.views })}`
          }
          color="bg-brand"
        />
        <Bars
          title={t('platform:monitoring.errorsPerDay')}
          days={m.days}
          value={(d) => d.serverErrors + d.clientErrors}
          label={(d) =>
            `${date(d.day)}: ${t('platform:monitoring.errorSplit', { server: d.serverErrors, client: d.clientErrors })}`
          }
          color="bg-red"
        />
      </div>

      <div className="mb-4 rounded-[14px] bg-card p-4 shadow-card">
        <h3 className="mb-2 text-[13.5px] font-medium text-soft">
          {t('platform:monitoring.perArea')}
        </h3>
        {m.areas.length === 0 ? (
          <p className="text-[14px] text-soft">{t('platform:monitoring.noUse')}</p>
        ) : (
          <ul className="grid gap-1.5 text-[14px]">
            {m.areas.map((a) => (
              <li key={a.area} className="grid grid-cols-[9rem_1fr_3.5rem] items-center gap-3">
                <span className="truncate">{area(a.area)}</span>
                <span className="h-2 rounded-full bg-mist" aria-hidden>
                  <span
                    className="block h-2 rounded-full bg-brand"
                    style={{ width: `${(a.views / maxArea) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{a.views}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="overflow-x-auto rounded-[14px] bg-card shadow-card">
        <table className="w-full min-w-[720px] text-[14px]">
          <caption className="px-4 pt-3 text-left text-[13.5px] font-medium text-soft">
            {t('platform:monitoring.errors')}
          </caption>
          <thead>
            <tr className="border-b border-line text-left text-[12.5px] text-soft">
              <th scope="col" className="px-4 py-2 font-medium">
                {t('platform:monitoring.source')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('platform:monitoring.where')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('platform:monitoring.message')}
              </th>
              <th scope="col" className="px-4 py-2 text-right font-medium">
                {t('platform:monitoring.count')}
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                {t('platform:monitoring.lastAt')}
              </th>
            </tr>
          </thead>
          <tbody>
            {m.errors.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-3 text-soft">
                  {t('platform:monitoring.noErrors')}
                </td>
              </tr>
            ) : (
              m.errors.map((e) => (
                <tr
                  key={`${e.source} ${e.area} ${e.message}`}
                  className="border-b border-line align-top last:border-b-0"
                >
                  <td className="px-4 py-2 whitespace-nowrap">
                    {t(`platform:monitoring.${e.source}`)}
                  </td>
                  {e.source === 'client' ? (
                    <td className="px-4 py-2">{area(e.area)}</td>
                  ) : (
                    <td className="px-4 py-2 font-mono text-[12.5px]">
                      {/* Line breaks after a slash, never inside a word of the route. */}
                      {e.area.split('/').map((part, i) => (
                        <Fragment key={i}>
                          {i > 0 && (
                            <>
                              /<wbr />
                            </>
                          )}
                          {part}
                        </Fragment>
                      ))}
                    </td>
                  )}
                  <td className="px-4 py-2">
                    {e.detail ? (
                      <details>
                        <summary className="cursor-pointer break-all">{e.message}</summary>
                        <pre className="mt-1 overflow-x-auto text-[12px] whitespace-pre text-soft">
                          {e.detail}
                        </pre>
                      </details>
                    ) : (
                      <span className="break-all">{e.message}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{e.count}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-soft">{time(e.lastAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** One bar per day; hover or focus a bar for its numbers. */
function Bars({
  title,
  days,
  value,
  label,
  color,
}: {
  title: string;
  days: MonitoringDay[];
  value: (d: MonitoringDay) => number;
  label: (d: MonitoringDay) => string;
  color: string;
}) {
  const { t } = useTranslation();
  const max = Math.max(1, ...days.map(value));
  return (
    <figure className="rounded-[14px] bg-card p-4 shadow-card">
      <figcaption className="mb-1 flex justify-between text-[13.5px] font-medium text-soft">
        <span>{title}</span>
        <span className="tabular-nums">{t('platform:monitoring.max', { max })}</span>
      </figcaption>
      <div className="flex h-28 items-end gap-[2px] border-b border-line">
        {days.map((d) => (
          <div
            key={d.day}
            role="img"
            tabIndex={0}
            title={label(d)}
            aria-label={label(d)}
            className="group flex h-full flex-1 items-end outline-none"
          >
            <div
              className={`w-full rounded-t-[4px] ${value(d) ? color : ''} group-hover:opacity-70 group-focus-visible:opacity-70`}
              style={{ height: `${(value(d) / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
    </figure>
  );
}
