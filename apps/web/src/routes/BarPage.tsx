import type { BillResponse } from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PayPanel } from '../components/PayPanel';
import { Receipt } from '../components/Receipt';
import { euro } from '../money';
import {
  useBarQueue,
  useBarSale,
  useClient,
  useLocationId,
  useMenu,
  useOutboxSync,
  usePour,
} from '../service/ServiceProvider';
import { useOutbox } from '../offline';
import { PageTitle } from '../shell/TabsLayout';
import { Link } from 'react-router';
import { useCan } from '../admin/hooks';

/**
 * Selling at the bar, without a table: tap drinks into an order, then take the money. Nothing is
 * stored until it is paid, so a sale that is walked away from leaves no open bill.
 */
export function BarPage() {
  const { t } = useTranslation();
  const menu = useMenu();
  const sell = useBarSale();
  const can = useCan();
  const queue = useBarQueue();
  const pour = usePour();
  useOutboxSync();
  const loc = useLocationId();
  const client = useClient();
  const waiting = useOutbox(loc);
  const [drawer, setDrawer] = useState<'open' | 'none' | 'error' | null>(null);
  const openDrawer = async () => {
    if (!loc) return;
    const r = await client.openDrawer(loc).catch(() => null);
    setDrawer(r === null ? 'error' : r.printers > 0 ? 'open' : 'none');
  };
  const refused = waiting.filter((q) => q.error).length;
  const [cart, setCart] = useState<Record<string, number>>({});
  const [receipt, setReceipt] = useState<BillResponse | null>(null);
  const drinks = (menu.data?.drinks ?? []).filter((d) => d.priceCents !== null);
  const lines = drinks
    .filter((d) => cart[d.id])
    .map((d) => ({
      dishId: d.id,
      name: d.name,
      quantity: cart[d.id]!,
      unitCents: d.priceCents!,
      seat: null,
    }));
  const totalCents = lines.reduce((s, l) => s + l.quantity * l.unitCents, 0);
  const add = (id: string, by: number) =>
    setCart(({ [id]: n = 0, ...rest }) => (n + by > 0 ? { ...rest, [id]: n + by } : rest));

  if (receipt)
    return (
      <Receipt
        place={t('tables:bar.title')}
        bill={receipt}
        onClose={() => {
          setReceipt(null);
          setCart({});
        }}
      />
    );
  return (
    <>
      <PageTitle>{t('tables:bar.title')}</PageTitle>
      {can('till.close') && (
        <div className="mx-1.5 mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link
            to="/bar/close"
            className="inline-flex min-h-10 items-center font-medium text-brand-ink no-underline"
          >
            {t('tables:close.title')} ›
          </Link>
          <button
            type="button"
            onClick={() => void openDrawer()}
            className="min-h-10 font-medium text-brand-ink"
          >
            {t('tables:bar.drawer')}
          </button>
          {drawer && (
            <span role="status" className="text-[13.5px] text-soft">
              {t(`tables:bar.drawer_${drawer}`)}
            </span>
          )}
        </div>
      )}
      {waiting.length > refused && (
        <p role="status" className="mx-1.5 mb-3 text-[14px] text-soft">
          {t('tables:bar.waiting', { count: waiting.length - refused })}
        </p>
      )}
      {refused > 0 && (
        <p role="alert" className="mx-1.5 mb-3 text-[14px] text-red">
          {t('tables:bar.refused', { count: refused })}
        </p>
      )}
      {(queue.data ?? []).length > 0 && (
        <>
          <h2 className="mx-1.5 mb-2 text-[13px] font-semibold tracking-normal text-soft">
            {t('tables:bar.fromTables')}
          </h2>
          <section
            aria-label={t('tables:bar.fromTables')}
            className="mb-4 rounded-[18px] bg-card px-3.5 py-1"
          >
            {queue.data!.map((q) => (
              <div
                key={q.lineId}
                className="flex items-center justify-between gap-2 border-b border-line py-2 text-[15px] last:border-b-0"
              >
                <span>
                  <b className="font-semibold">
                    {q.quantity}× {q.name}
                  </b>
                  <span className="text-[13px] text-soft">
                    {' '}
                    · {t('tables:table', { label: q.table })}
                    {q.seat !== null && ` · ${t('tables:bill.seat', { seat: q.seat })}`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={pour.isPending}
                  onClick={() => pour.mutate(q.lineId)}
                  aria-label={t('tables:bar.poured', { name: q.name, table: q.table })}
                  className="min-h-10 rounded-full bg-brand px-4 text-[14px] font-semibold text-white"
                >
                  {t('tables:bar.done')}
                </button>
              </div>
            ))}
          </section>
        </>
      )}
      {menu.isError && !menu.data && (
        <p role="alert" className="mx-1.5 mb-3 text-sm text-red">
          {t('common:loadError')}
        </p>
      )}
      {menu.data && drinks.length === 0 && (
        <p className="mx-1.5 text-sm text-soft">{t('tables:bar.noDrinks')}</p>
      )}
      <section className="flex flex-wrap gap-2 rounded-[18px] bg-card p-3">
        {drinks.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => add(d.id, 1)}
            aria-label={t('tables:drinks.add', { name: d.name, price: euro(d.priceCents!) })}
            className="min-h-12 rounded-full bg-mist px-4 text-[15px] font-semibold"
          >
            + {d.name} <span className="font-normal text-soft">{euro(d.priceCents!)}</span>
          </button>
        ))}
      </section>
      {lines.length > 0 && (
        <>
          <h2 className="mx-1.5 mt-4 mb-2 text-[13px] font-semibold tracking-normal text-soft">
            {t('tables:bar.order')}
          </h2>
          <section
            aria-label={t('tables:bar.order')}
            className="rounded-[18px] bg-card px-3.5 py-1"
          >
            {lines.map((l) => (
              <div
                key={l.dishId}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 border-b border-line py-2 text-[14.5px] last:border-b-0"
              >
                <span className="tabular-nums text-soft">{l.quantity}×</span>
                <span>{l.name}</span>
                <span className="tabular-nums">{euro(l.quantity * l.unitCents)}</span>
                <button
                  type="button"
                  onClick={() => add(l.dishId, -1)}
                  aria-label={t('tables:bar.less', { name: l.name })}
                  className="relative grid size-7 place-items-center rounded-full bg-mist text-soft after:absolute after:-inset-2 after:content-['']"
                >
                  −
                </button>
              </div>
            ))}
          </section>
          <PayPanel
            bill={{ lines, totalCents, paidCents: 0 }}
            splittable={false}
            onPay={(payment) =>
              sell.mutateAsync({
                sale: {
                  lines: lines.map(({ dishId, quantity }) => ({ dishId, quantity })),
                  payment,
                },
                lines,
              })
            }
            onPaid={setReceipt}
          />
        </>
      )}
    </>
  );
}
