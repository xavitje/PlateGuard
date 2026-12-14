import type { BillResponse } from '@plateguard/contracts';
import { useTranslation } from 'react-i18next';
import { euro } from '../money';

/** The table's bill so far: what was ordered per seat, the total and the btw in it. */
export function BillSummary({ bill }: { bill: BillResponse }) {
  const { t } = useTranslation();
  return (
    <>
      <h2 className="mx-1.5 mt-4 mb-2 text-[13px] font-semibold tracking-normal text-soft">
        {t('tables:bill.title')}
      </h2>
      <section aria-label={t('tables:bill.title')} className="rounded-[18px] bg-card px-3.5 py-1">
        {bill.lines.map((l, i) => (
          <div
            key={i}
            className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 border-b border-line py-2.5 text-[14.5px]"
          >
            <span className="text-soft tabular-nums">{l.quantity}×</span>
            <span>
              {l.name}
              {l.seat !== null && (
                <span className="text-[12.5px] text-soft">
                  {' '}
                  · {t('tables:bill.seat', { seat: l.seat })}
                </span>
              )}
            </span>
            <span className="tabular-nums">{euro(l.quantity * l.unitCents)}</span>
          </div>
        ))}
        <div className="flex items-baseline justify-between py-3 text-[16px] font-semibold">
          <span>{t('tables:bill.total')}</span>
          <span className="tabular-nums">{euro(bill.totalCents)}</span>
        </div>
        {bill.vat.map((v) => (
          <p key={v.rate} className="flex justify-between pb-2 text-[12.5px] text-soft">
            <span>{t('tables:bill.vat', { rate: v.rate })}</span>
            <span className="tabular-nums">{euro(v.vatCents)}</span>
          </p>
        ))}
      </section>
    </>
  );
}
