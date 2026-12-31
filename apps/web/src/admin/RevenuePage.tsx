import type { RevenueResponse } from '@plateguard/contracts';
import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { segmentItem, segmentTrack } from '../components/segment';
import { button, input, panel } from './ui';
import { amountText, euro } from '../money';
import { useClient, useLocationId } from '../service/ServiceProvider';
import { PageHeader } from '../shell/TabsLayout';

const PRESETS = ['today', 'week', 'month', 'lastMonth', 'year'] as const;
type Preset = (typeof PRESETS)[number];

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** from..to of a preset, as Amsterdam calendar dates; weeks start on Monday. */
export function presetRange(preset: Preset, today: string): { from: string; to: string } {
  const t = Date.parse(`${today}T00:00:00Z`);
  const [y, m] = [today.slice(0, 4), today.slice(5, 7)];
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: iso(t - ((new Date(t).getUTCDay() + 6) % 7) * 86_400_000), to: today };
    case 'month':
      return { from: `${y}-${m}-01`, to: today };
    case 'lastMonth': {
      const first = Date.parse(`${y}-${m}-01T00:00:00Z`);
      return { from: iso(first - 86_400_000).slice(0, 8) + '01', to: iso(first - 86_400_000) };
    }
    case 'year':
      return { from: `${y}-01-01`, to: today };
  }
}

/** Semicolons and comma decimals, as Dutch spreadsheets open it. */
export function revenueCsv(r: RevenueResponse, t: TFunction): string {
  const rows: string[][] = [
    [t('admin:revenue.csv.period'), `${r.from} – ${r.to}`],
    [t('admin:revenue.tile.total'), amountText(r.totalCents)],
    [t('admin:revenue.tile.bills'), String(r.bills)],
    [],
    [t(`admin:revenue.csv.${r.unit}`), t('admin:revenue.tile.bills'), t('admin:revenue.amount')],
    ...r.periods.map((p) => [p.period, String(p.bills), amountText(p.totalCents)]),
    [],
    [
      t('admin:revenue.csv.rate'),
      t('admin:revenue.csv.gross'),
      t('admin:revenue.csv.vat'),
      t('admin:revenue.csv.net'),
    ],
    ...r.vat.map((v) => [
      `${v.rate}%`,
      amountText(v.grossCents),
      amountText(v.vatCents),
      amountText(v.netCents),
    ]),
    [],
    [t('admin:revenue.product'), t('admin:revenue.quantity'), t('admin:revenue.amount')],
    ...r.products.map((p) => [p.name, String(p.quantity), amountText(p.totalCents)]),
  ];
  const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return rows.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n';
}

/**
 * Turnover over a period from the paid bills: totals, btw, how it was paid, per day (or month)
 * and per product, with a CSV for the accountant. The day close stays at the till.
 */
export function RevenuePage() {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const loc = useLocationId();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(
    new Date(),
  );
  const [range, setRange] = useState(() => presetRange('month', today));
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const q = useQuery({
    queryKey: ['admin', 'revenue', loc, range.from, range.to],
    queryFn: () => client.revenue(loc!, range),
    enabled: !!loc && valid,
  });
  const r = q.data;
  const preset = PRESETS.find((p) => {
    const x = presetRange(p, today);
    return x.from === range.from && x.to === range.to;
  });
  const download = () => {
    if (!r) return;
    const url = URL.createObjectURL(
      new Blob([revenueCsv(r, t)], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `omzet-${r.from}-${r.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const num = new Intl.NumberFormat(i18n.language);
  const periodLabel = (p: string) =>
    r?.unit === 'month'
      ? new Date(`${p}-01T12:00:00Z`).toLocaleDateString(i18n.language, {
          month: 'long',
          year: 'numeric',
        })
      : new Date(`${p}T12:00:00Z`).toLocaleDateString(i18n.language, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        });
  const peak = Math.max(1, ...(r?.periods.map((p) => p.totalCents) ?? []));
  const card = `${panel} grid content-start gap-3 p-5 sm:p-6`;
  const row = 'flex justify-between gap-3 border-t border-line pt-3 tabular-nums';

  return (
    <>
      <PageHeader title={t('admin:nav.revenue')} description={t('admin:revenue.intro')} />
      <div className="mb-5 grid gap-3">
        <div role="radiogroup" aria-label={t('admin:revenue.period')} className={segmentTrack}>
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={preset === p}
              onClick={() => setRange(presetRange(p, today))}
              className={segmentItem(preset === p)}
            >
              {t(`admin:revenue.preset.${p}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5 font-semibold">
            {t('admin:revenue.from')}
            <input
              type="date"
              className={input}
              value={range.from}
              onChange={(e) => setRange({ ...range, from: e.target.value })}
            />
          </label>
          <label className="grid gap-1.5 font-semibold">
            {t('admin:revenue.to')}
            <input
              type="date"
              className={input}
              value={range.to}
              onChange={(e) => setRange({ ...range, to: e.target.value })}
            />
          </label>
          <button type="button" className={button} disabled={!r} onClick={download}>
            {t('admin:revenue.csv.download')}
          </button>
        </div>
      </div>

      {q.isError && (
        <p role="alert" className="text-red">
          {t('common:loadError')}
        </p>
      )}
      {!r && !q.isError && valid && <p className="text-soft">{t('common:loading')}</p>}
      {r && (
        <div className="grid gap-5">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
            <section aria-label={t(`admin:revenue.per.${r.unit}`)} className={card}>
              <dl className="mb-2 flex flex-wrap items-end gap-x-8 gap-y-3 tabular-nums">
                {(
                  [
                    ['total', euro(r.totalCents)],
                    ['bills', num.format(r.bills)],
                    ['average', euro(r.bills ? Math.round(r.totalCents / r.bills) : 0)],
                    ['tips', euro(r.tipCents)],
                  ] as const
                ).map(([key, value]) => (
                  <div key={key} className={key === 'total' ? 'w-full' : ''}>
                    <dt className="text-soft">{t(`admin:revenue.tile.${key}`)}</dt>
                    <dd
                      className={
                        key === 'total'
                          ? 'text-[clamp(40px,4.4vw,56px)] leading-[1.1] font-bold tracking-[-0.04em]'
                          : 'text-[22px] font-bold'
                      }
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <h2 className="font-semibold">{t(`admin:revenue.per.${r.unit}`)}</h2>
              <ul className="grid gap-1.5 text-sm">
                {r.periods.map((p) => (
                  <li
                    key={p.period}
                    className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3"
                  >
                    <span className="text-soft">{periodLabel(p.period)}</span>
                    <span className="h-4 rounded-[4px] bg-mist">
                      <span
                        className="block h-full rounded-[4px] bg-brand"
                        style={{ width: `${(Math.max(0, p.totalCents) / peak) * 100}%` }}
                      />
                    </span>
                    <span className="tabular-nums">{euro(p.totalCents)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="grid gap-5">
              <section aria-label={t('admin:revenue.vatTitle')} className={card}>
                <h2 className="text-[22px] font-bold">{t('admin:revenue.vatTitle')}</h2>
                {r.vat.length === 0 && <p className="text-soft">{t('admin:revenue.none')}</p>}
                {r.vat.map((v) => (
                  <p key={v.rate} className={row}>
                    <span>{t('tables:receipt.vat', { rate: v.rate, net: euro(v.netCents) })}</span>
                    <span>{euro(v.vatCents)}</span>
                  </p>
                ))}
              </section>
              <section aria-label={t('admin:revenue.paidTitle')} className={card}>
                <h2 className="text-[22px] font-bold">{t('admin:revenue.paidTitle')}</h2>
                {r.payments.length === 0 && <p className="text-soft">{t('admin:revenue.none')}</p>}
                {r.payments.map((p) => (
                  <p key={p.method} className={row}>
                    <span>
                      {t(`tables:receipt.${p.method}`)} ({p.count})
                    </span>
                    <span>{euro(p.amountCents)}</span>
                  </p>
                ))}
                <p className={`${row} text-soft`}>
                  <span>{t('tables:close.correctionsCount', { count: r.corrections.count })}</span>
                  <span>{euro(r.corrections.cents)}</span>
                </p>
              </section>
            </div>
          </div>

          <section aria-label={t('admin:revenue.productsTitle')} className={card}>
            <h2 className="text-[22px] font-bold">{t('admin:revenue.productsTitle')}</h2>
            {r.products.length === 0 ? (
              <p className="text-soft">{t('admin:revenue.none')}</p>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="text-left text-sm text-soft">
                    <th className="py-3 font-medium">{t('admin:revenue.product')}</th>
                    <th className="py-3 text-right font-medium">{t('admin:revenue.quantity')}</th>
                    <th className="py-3 text-right font-medium">{t('admin:revenue.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.products.map((p) => (
                    <tr key={p.name} className="border-t border-line">
                      <td className="py-3">{p.name}</td>
                      <td className="py-3 text-right tabular-nums">{num.format(p.quantity)}</td>
                      <td className="py-3 text-right tabular-nums">{euro(p.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </>
  );
}
