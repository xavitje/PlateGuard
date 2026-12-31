import type { TillReportResponse } from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Link } from 'react-router';
import { Keypad, typeAmount } from '../components/Keypad';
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
import { button, input, panel, primary } from '../admin/ui';

const row = 'flex justify-between gap-3 border-t border-line px-5 py-3 tabular-nums';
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
    <section aria-label={title} className={`receipt ${panel} pb-3`}>
      <div className="p-5">
        <h2 className="text-soft">{title}</h2>
        {r.closedAt && <p className="text-sm text-soft">{dateTime(r.closedAt)}</p>}
        <p>
          <span className="sr-only">{t('tables:close.turnover')}</span>
          <span className="text-[clamp(40px,4vw,52px)] leading-[1.1] font-bold tracking-[-0.04em] tabular-nums">
            {euro(r.totalCents)}
          </span>
        </p>
      </div>
      <p className={row}>
        <span>{t('tables:close.bills')}</span>
        <span>{r.bills}</span>
      </p>
      {r.vat.map((v) => (
        <p key={v.rate} className={row}>
          <span>{t('tables:receipt.vat', { rate: v.rate, net: euro(v.netCents) })}</span>
          <span>{euro(v.vatCents)}</span>
        </p>
      ))}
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
          <p className={`${row} text-[22px] font-bold ${r.differenceCents ? 'text-red' : ''}`}>
            <span>{t('tables:close.difference')}</span>
            <span>{euro(r.differenceCents ?? 0)}</span>
          </p>
        </>
      )}
      {r.open.bills > 0 && (
        <p
          role="note"
          className="border-t border-line px-5 pt-3 pb-2 text-sm font-semibold text-red"
        >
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
      <header className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 print:hidden">
        <Link to="/bar" className={button}>
          {t('tables:close.back')}
        </Link>
        <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">
          {t('tables:close.title')}
        </h1>
      </header>
      {(report.isError || close.isError) && (
        <p role="alert" className="mb-3 text-red">
          {t(report.isError ? 'common:loadError' : 'common:saveError')}
        </p>
      )}
      {closed ? (
        <div className="max-w-xl">
          <Report r={closed} title={t('tables:close.closedTitle')} />
          <div className="mt-4 grid grid-cols-2 gap-3 print:hidden">
            <button type="button" className={button} onClick={() => window.print()}>
              {t('tables:receipt.print')}
            </button>
            <button type="button" className={button} onClick={() => download(closed, t)}>
              {t('tables:close.csv.download')}
            </button>
          </div>
        </div>
      ) : (
        r && (
          <div className="grid items-start gap-6 lg:grid-cols-3">
            <Report r={r} title={t('tables:close.sinceLast')} />
            <section aria-label={t('tables:close.count')} className="grid gap-4">
              <div>
                <h2 className="text-[22px] font-bold">{t('tables:close.count')}</h2>
                <p className="text-soft">{t('tables:close.hint')}</p>
              </div>
              <label className="grid gap-2 font-semibold">
                {t('tables:close.countedCash')} (€)
                <input
                  className={`${input} min-h-[72px] text-right text-[44px] font-bold tracking-[-0.03em] tabular-nums`}
                  inputMode="decimal"
                  placeholder="0,00"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                />
              </label>
              <Keypad onKey={(k) => setCounted(typeAmount(counted, k))} />
            </section>
            <section className={`${panel} pt-1.5`} aria-live="polite">
              <p className={`${row} border-t-0`}>
                <span>{t('tables:close.expected')}</span>
                <span>{euro(r.expectedCashCents)}</span>
              </p>
              <p className={row}>
                <span>{t('tables:close.counted')}</span>
                <span>{countedCents === null ? '–' : euro(countedCents)}</span>
              </p>
              <p className={`${row} text-[22px] font-bold`}>
                <span>{t('tables:close.difference')}</span>
                <span>
                  {countedCents === null ? '–' : euro(countedCents - r.expectedCashCents)}
                </span>
              </p>
              <div className="grid gap-3 border-t border-line p-5">
                {waiting > 0 && (
                  <p role="alert" className="text-sm text-red">
                    {t('tables:close.waiting', { count: waiting })}
                  </p>
                )}
                <button
                  type="button"
                  className={`${primary} min-h-16 w-full text-[19px]!`}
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
              </div>
            </section>
          </div>
        )
      )}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2 print:hidden">
        {(closes.data ?? []).length > 0 && (
          <section className={panel}>
            <h2 className="p-5 text-[22px] font-bold">{t('tables:close.earlier')}</h2>
            {closes.data!.map((z) => (
              <div key={z.seqTo} className={`${row} items-center`}>
                <span>
                  {z.closedAt && dateTime(z.closedAt)}
                  <span className="block text-soft">{euro(z.totalCents)}</span>
                </span>
                <button type="button" className={button} onClick={() => download(z, t)}>
                  CSV
                </button>
              </div>
            ))}
          </section>
        )}
        {can('org.export') && <AuditfileSection />}
      </div>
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
  return (
    <section aria-label={t('tables:auditfile.title')} className={`${panel} grid gap-4 p-5`}>
      <h2 className="text-[22px] font-bold">{t('tables:auditfile.title')}</h2>
      <p className="text-sm text-soft">{t('tables:auditfile.hint')}</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1">
          <span className="font-semibold">{t('tables:auditfile.from')}</span>
          <input
            type="date"
            className={input}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">{t('tables:auditfile.to')}</span>
          <input type="date" className={input} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <label className="grid gap-1">
        <span className="font-semibold">{t('tables:auditfile.vatNumber')}</span>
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
        className={primary}
        disabled={!valid || state === 'busy'}
        onClick={() => void get()}
      >
        {t('tables:auditfile.download')}
      </button>
    </section>
  );
}
