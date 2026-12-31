import type { BillResponse } from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PayPanel } from '../components/PayPanel';
import { Receipt } from '../components/Receipt';
import { DrinkMenu } from '../components/DrinkMenu';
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
import { button, fillScreen, panel, primarySoft } from '../admin/ui';
import { PageHeader } from '../shell/TabsLayout';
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
  const tables = queue.data ?? [];
  return (
    <div className={fillScreen}>
      <PageHeader
        title={t('tables:bar.title')}
        actions={
          can('till.close') && (
            <div className="flex flex-wrap items-center gap-3">
              {drawer && (
                <span role="status" className="text-sm text-soft">
                  {t(`tables:bar.drawer_${drawer}`)}
                </span>
              )}
              <button type="button" onClick={() => void openDrawer()} className={button}>
                {t('tables:bar.drawer')}
              </button>
              <Link to="/bar/close" className={button}>
                {t('tables:close.title')}
              </Link>
            </div>
          )
        }
      />
      {waiting.length > refused && (
        <p role="status" className="mb-3 text-soft">
          {t('tables:bar.waiting', { count: waiting.length - refused })}
        </p>
      )}
      {refused > 0 && (
        <p role="alert" className="mb-3 text-red">
          {t('tables:bar.refused', { count: refused })}
        </p>
      )}
      {menu.isError && !menu.data && (
        <p role="alert" className="mb-3 text-red">
          {t('common:loadError')}
        </p>
      )}
      <div className="grid items-start gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[264px_minmax(0,1fr)_320px] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch xl:grid-cols-[300px_minmax(0,1fr)_340px]">
        {tables.length > 0 ? (
          <section
            aria-label={t('tables:bar.fromTables')}
            className={`${panel} flex min-h-0 flex-col`}
          >
            <h2 className="p-5 text-[22px] font-bold">{t('tables:bar.fromTables')}</h2>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {tables.map((q) => (
                <li
                  key={q.lineId}
                  className="flex items-center justify-between gap-3 border-t border-line px-5 py-3"
                >
                  <span className="min-w-0">
                    <b className="block font-semibold">
                      {q.quantity}× {q.name}
                    </b>
                    <span className="text-sm text-soft">
                      {t('tables:table', { label: q.table })}
                      {q.seat !== null && ` · ${t('tables:bill.seat', { seat: q.seat })}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={pour.isPending}
                    onClick={() => pour.mutate(q.lineId)}
                    aria-label={t('tables:bar.poured', { name: q.name, table: q.table })}
                    className={primarySoft}
                  >
                    {t('tables:bar.done')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <div className={`${panel} p-5 max-lg:hidden`}>
            <p className="text-[22px] font-bold">{t('tables:bar.fromTables')}</p>
            <p className="text-soft">{t('tables:bar.nothingWaiting')}</p>
          </div>
        )}
        <div className="min-w-0 lg:overflow-y-auto lg:p-0.5">
          {menu.data && drinks.length === 0 && (
            <p className="text-soft">{t('tables:bar.noDrinks')}</p>
          )}
          {drinks.length > 0 && (
            <DrinkMenu drinks={drinks} layout={menu.data?.layout} onAdd={(d) => add(d.id, 1)} />
          )}
        </div>
        {lines.length > 0 ? (
          <div className={`${panel} flex min-h-0 flex-col lg:overflow-y-auto`}>
            <section aria-label={t('tables:bar.order')} className="flex-1">
              <h2 className="p-5 text-[22px] font-bold">{t('tables:bar.order')}</h2>
              <ul>
                {lines.map((l) => (
                  <li
                    key={l.dishId}
                    className="flex items-center gap-3 border-t border-line px-5 py-3 tabular-nums"
                  >
                    <span className="min-w-0 flex-1 font-semibold">
                      {l.quantity}× <span>{l.name}</span>
                    </span>
                    <span>{euro(l.quantity * l.unitCents)}</span>
                    <button
                      type="button"
                      onClick={() => add(l.dishId, -1)}
                      aria-label={t('tables:bar.less', { name: l.name })}
                      className="-my-2 -mr-2.5 grid size-11 place-items-center rounded-full text-[22px] text-soft hover:bg-hover"
                    >
                      −
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <p
              className="flex justify-between border-t border-line px-5 py-3 text-[22px] font-bold tabular-nums"
              aria-live="polite"
            >
              <span>{t('tables:bill.total')}</span>
              <span>{euro(totalCents)}</span>
            </p>
            <div className="grid gap-3 px-5 pb-5">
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
              <p className="text-sm text-soft">{t('tables:bar.notStored')}</p>
            </div>
          </div>
        ) : (
          <div className={`${panel} p-5 max-lg:hidden`}>
            <p className="text-[22px] font-bold">{t('tables:bar.order')}</p>
            <p className="text-soft">{t('tables:bar.empty')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
