import type { BillResponse } from '@plateguard/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { panel } from '../admin/ui';
import { euro } from '../money';

/** The table's bill so far: what was ordered per seat, the total and the btw in it. */
export function BillSummary({
  bill,
  removable,
  onRemove,
  paper,
  children,
}: {
  bill: BillResponse;
  removable?: Set<string>;
  /** Shown only for lines that may be taken off here (drinks); plates go via their own cancel. */
  onRemove?: (line: BillResponse['lines'][number]) => void;
  /** As the paper bill on the pay screen, with a torn edge. */
  paper?: boolean;
  /** Under the total: the button to settle. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('tables:bill.title')}
      className={`flex min-h-0 flex-col tabular-nums ${paper ? 'torn bg-card px-2 pt-2' : panel}`}
    >
      <div className="px-5 pt-5 pb-4">
        <h2 className="text-[22px] font-bold">{t('tables:bill.title')}</h2>
        {!paper && <p className="text-sm text-soft">{t('tables:bill.live')}</p>}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {bill.lines.map((l, i) => (
          <li key={i} className="flex items-center gap-3 border-t border-line px-5 py-3">
            <span className="min-w-0 flex-1">
              <span className="font-semibold">
                {l.quantity > 1 && `${l.quantity}× `}
                <span>{l.name}</span>
              </span>
              {l.seat !== null && (
                <span className="block text-sm text-soft first-letter:uppercase">
                  {t('tables:bill.seat', { seat: l.seat })}
                </span>
              )}
            </span>
            <span>{euro(l.quantity * l.unitCents)}</span>
            {onRemove && l.dishId && removable?.has(l.dishId) && (
              <button
                type="button"
                onClick={() => onRemove(l)}
                aria-label={t('tables:bill.remove', { name: l.name })}
                className="-my-2 -mr-2.5 grid size-11 place-items-center rounded-full text-[22px] text-soft hover:bg-hover"
              >
                −
              </button>
            )}
          </li>
        ))}
      </ul>
      <div
        className={`flex items-baseline justify-between px-5 pt-3 pb-1 text-[22px] font-bold ${paper ? 'border-t-2 border-ink' : 'border-t border-line'}`}
      >
        <span>{t('tables:bill.total')}</span>
        <span>{euro(bill.totalCents)}</span>
      </div>
      <div className="pb-3">
        {bill.vat.map((v) => (
          <p key={v.rate} className="flex justify-between px-5 text-sm text-soft">
            <span>{t('tables:bill.vat', { rate: v.rate })}</span>
            <span>{euro(v.vatCents)}</span>
          </p>
        ))}
      </div>
      {children && <div className="px-5 pb-5">{children}</div>}
    </section>
  );
}
