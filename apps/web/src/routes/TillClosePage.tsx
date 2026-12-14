import type { TillReportResponse } from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link } from 'react-router';
import { ChevronLeft } from '../components/icons';
import { euro, toCents } from '../money';
import { useCan } from '../admin/hooks';
import {
  useClient,
  useCloseDay,
  useLocationId,
  useOutboxSync,
  useTillCloses,
  useTillReport,
} from '../service/ServiceProvider';
import { useOutbox } from '../offline';
import { PageTitle } from '../shell/TabsLayout';

const row = 'flex justify-between gap-3 tabular-nums';
const dateTime = (iso: string) => new Date(iso).toLocaleString('nl-NL');

/** Semicolons and comma decimals, as Dutch spreadsheets open it. */
export function reportCsv(r: TillReportResponse, t: TFunction): string {
  const amount = (c: number) => (c / 100).toFixed(2).replace('.', ',');
  const rows: [string, string, string][] = [
    [t('tables:close.csv.closed'), r.closedAt ? dateTime(r.closedAt) : '', ''],
    [t('tables:close.csv.journal'), `${r.seqFrom}–${r.seqTo ?? ''}`, ''],
    [t('tables:close.bills'), String(r.bills), ''],
    [t('tables:close.turnover'), '', amount(r.totalCents)],
    ...r.vat.flatMap((v): [string, string, string][] => [
      [t('tables:close.csv.gross', { rate: v.rate }), '', amount(v.grossCents)],
      [t('tables:close.csv.vat', { rate: v.rate }), '', amount(v.vatCents)],
      [t('tables:close.csv.net', { rate: v.rate }), '', amount(v.netCents)],
    ]),
    ...r.payments.map((p): [string, string, string] => [
      t(`tables:receipt.${p.method}`),
      String(p.count),
      amount(p.amountCents),
    ]),
    [t('tables:close.tips'), '', amount(r.tipCents)],
    [t('tables:close.corrections'), String(r.corrections.count), amount(r.corrections.cents)],
    [t('tables:close.expectedCash'), '', amount(r.expectedCashCents)],
    [
      t('tables:close.countedCash'),
      '',
      r.countedCashCents === null ? '' : amount(r.countedCashCents),
    ],
    [t('tables:close.difference'), '', r.differenceCents === null ? '' : amount(r.differenceCents)],
  ];
  const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

function download(r: TillReportResponse, t: TFunction) {
  const url = URL.createObjectURL(new Blob([reportCsv(r, t)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `z-${(r.closedAt ?? new Date().toISOString()).slice(0, 10)}-${r.seqTo ?? 'x'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** The figures of a period, as on screen and on paper. */
function Report({ r, title }: { r: TillReportResponse; title: string }) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={title}
      className="receipt grid gap-1.5 rounded-[18px] bg-card p-4 text-[14.5px]"
    >
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {r.closedAt && <p className="text-[13px] text-soft">{dateTime(r.closedAt)}</p>}
      <p className={row}>
        <span>{t('tables:close.bills')}</span>
        <span>{r.bills}</span>
      </p>
      <p className={`${row} text-[16px] font-semibold`}>
        <span>{t('tables:close.turnover')}</span>
        <span>{euro(r.totalCents)}</span>
      </p>
      {r.vat.map((v) => (
        <p key={v.rate} className={`${row} text-[13px] text-soft`}>
          <span>{t('tables:receipt.vat', { rate: v.rate, net: euro(v.netCents) })}</span>
          <span>{euro(v.vatCents)}</span>
        </p>
      ))}
      <div className="mt-1 border-t border-dashed border-line pt-1.5">
        {r.payments.map((p) => (
          <p key={p.method} className={row}>
            <span>
              {t(`tables:receipt.${p.method}`)} ({p.count})
            </span>
            <span>{euro(p.amountCents)}</span>
          </p>
        ))}
        <p className={row}>
          <span>{t('tables:close.tips')}</span>
          <span>{euro(r.tipCents)}</span>
        </p>
        <p className={row}>
          <span>{t('tables:close.correctionsCount', { count: r.corrections.count })}</span>
          <span>{euro(r.corrections.cents)}</span>
        </p>
      </div>
      <div className="mt-1 border-t border-dashed border-line pt-1.5">
        <p className={row}>
          <span>{t('tables:close.expectedCash')}</span>
          <span>{euro(r.expectedCashCents)}</span>
        </p>
        {r.countedCashCents !== null && (
          <>
            <p className={row}>
              <span>{t('tables:close.countedCash')}</span>
              <span>{euro(r.countedCashCents)}</span>
            </p>
            <p className={`${row} font-semibold ${r.differenceCents ? 'text-red' : ''}`}>
              <span>{t('tables:close.difference')}</span>
              <span>{euro(r.differenceCents ?? 0)}</span>
            </p>
          </>
        )}
      </div>
      {r.open.bills > 0 && (
        <p role="note" className="mt-1 text-[13px] font-semibold text-red">
          {t('tables:close.open', { bills: r.open.bills, paid: euro(r.open.paidCents) })}
        </p>
      )}
    </section>
  );
}

/**
 * The day close (Z-report): what was sold and paid since the last close, the cash counted against
 * what should be in the drawer, and then the day is closed for good. Also the earlier closes.
 */
export function TillClosePage() {
  const { t } = useTranslation();
  const report = useTillReport();
  const closes = useTillCloses();
  const close = useCloseDay();
  const can = useCan();
  useOutboxSync();
  // Sales kept offline on this device are not on the server yet: close the day after they are.
  const waiting = useOutbox(useLocationId()).length;
  const [counted, setCounted] = useState('');
  const [closed, setClosed] = useState<TillReportResponse | null>(null);
  const countedCents = toCents(counted);
  const r = report.data;

  return (
    <>
      <Link
        to="/bar"
        className="inline-flex min-h-10 items-center gap-0.5 px-1 font-medium text-brand-ink no-underline print:hidden"
      >
        <ChevronLeft width={20} height={20} />
        {t('tables:bar.title')}
      </Link>
      <PageTitle>{t('tables:close.title')}</PageTitle>
      {(report.isError || close.isError) && (
        <p role="alert" className="mx-1.5 mb-3 text-sm text-red">
          {t(report.isError ? 'common:loadError' : 'common:saveError')}
        </p>
      )}
      {closed ? (
        <>
          <Report r={closed} title={t('tables:close.closedTitle')} />
          <div className="mt-3 grid grid-cols-2 gap-2 print:hidden">
            <button
              type="button"
              className="min-h-11 rounded-[13px] bg-mist font-semibold"
              onClick={() => window.print()}
            >
              {t('tables:receipt.print')}
            </button>
            <button
              type="button"
              className="min-h-11 rounded-[13px] bg-mist font-semibold"
              onClick={() => download(closed, t)}
            >
              {t('tables:close.csv.download')}
            </button>
          </div>
        </>
      ) : (
        r && (
          <>
            <Report r={r} title={t('tables:close.sinceLast')} />
            <section
              aria-label={t('tables:close.count')}
              className="mt-3 grid gap-3 rounded-[18px] bg-card p-3.5"
            >
              <label className="grid gap-1 text-[13px] text-soft">
                {t('tables:close.countedCash')} (€)
                <input
                  className="min-h-11 rounded-[11px] border border-line bg-raised px-3 text-[15px] tabular-nums"
                  inputMode="decimal"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                />
              </label>
              {countedCents !== null && (
                <p className={`${row} font-semibold`} aria-live="polite">
                  <span>{t('tables:close.difference')}</span>
                  <span>{euro(countedCents - r.expectedCashCents)}</span>
                </p>
              )}
              <p className="text-[12.5px] text-soft">{t('tables:close.hint')}</p>
              {waiting > 0 && (
                <p role="alert" className="text-[14px] text-red">
                  {t('tables:close.waiting', { count: waiting })}
                </p>
              )}
              <button
                type="button"
                className="min-h-12 rounded-[13px] bg-brand px-3 font-semibold text-white disabled:opacity-50"
                disabled={countedCents === null || close.isPending || waiting > 0}
                onClick={() =>
                  countedCents !== null &&
                  close.mutate(countedCents, {
                    onSuccess: (z) => {
                      setClosed(z);
                      setCounted('');
                    },
                  })
                }
              >
                {t('tables:close.button')}
              </button>
            </section>
          </>
        )
      )}
      {(closes.data ?? []).length > 0 && (
        <div className="print:hidden">
          <h2 className="mx-1.5 mt-5 mb-2 text-[13px] font-semibold tracking-normal text-soft">
            {t('tables:close.earlier')}
          </h2>
          <section className="rounded-[18px] bg-card px-3.5 py-1">
            {closes.data!.map((z) => (
              <div
                key={z.seqTo}
                className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-[14.5px] last:border-b-0"
              >
                <span>
                  {z.closedAt && dateTime(z.closedAt)}
                  <span className="text-soft"> · {euro(z.totalCents)}</span>
                </span>
                <button
                  type="button"
                  className="min-h-9 rounded-full bg-mist px-3 text-[13px] font-semibold"
                  onClick={() => download(z, t)}
                >
                  CSV
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
      {can('org.export') && <AuditfileSection />}
    </>
  );
}

/**
 * The Auditfile Afrekensystemen for the tax office or the accountant: every sale of a period
 * in the standard XML format. Only the owner downloads it.
 */
function AuditfileSection() {
  const { t } = useTranslation();
  const client = useClient();
  const loc = useLocationId();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(
    new Date(),
  );
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const [vatNumber, setVatNumber] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const valid = !!from && !!to && from <= to;
  const get = async () => {
    if (!loc) return;
    setState('busy');
    try {
      const blob = await client.auditfile(loc, { from, to, vatNumber: vatNumber.trim() });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auditfile-${from}-${to}.xml`;
      a.click();
      URL.revokeObjectURL(url);
      setState('idle');
    } catch {
      setState('error');
    }
  };
  const input = 'min-h-11 w-full rounded-[11px] border border-line bg-mist px-3 text-[15px]';
  return (
    <div className="print:hidden">
      <h2 className="mx-1.5 mt-5 mb-2 text-[13px] font-semibold tracking-normal text-soft">
        {t('tables:auditfile.title')}
      </h2>
      <section
        aria-label={t('tables:auditfile.title')}
        className="grid gap-3 rounded-[18px] bg-card p-4 text-[14.5px]"
      >
        <p className="text-[13px] text-soft">{t('tables:auditfile.hint')}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1">
            <span className="font-medium">{t('tables:auditfile.from')}</span>
            <input
              type="date"
              className={input}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            <span className="font-medium">{t('tables:auditfile.to')}</span>
            <input
              type="date"
              className={input}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <label className="grid gap-1">
          <span className="font-medium">{t('tables:auditfile.vatNumber')}</span>
          <input
            className={input}
            value={vatNumber}
            maxLength={30}
            placeholder="NL000000000B01"
            onChange={(e) => setVatNumber(e.target.value)}
          />
        </label>
        {state === 'error' && (
          <p role="alert" className="text-red">
            {t('common:loadError')}
          </p>
        )}
        <button
          type="button"
          className="min-h-12 rounded-[13px] bg-brand px-3 font-semibold text-white disabled:opacity-50"
          disabled={!valid || state === 'busy'}
          onClick={() => void get()}
        >
          {t('tables:auditfile.download')}
        </button>
      </section>
    </div>
  );
}
