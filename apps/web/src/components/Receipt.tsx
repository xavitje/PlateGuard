import type { BillResponse } from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { euro } from '../money';
import { useClient, useLocationId } from '../service/ServiceProvider';

/** The receipt of a paid bill, on screen and on paper (only this prints). */
export function Receipt({
  place,
  bill,
  onClose,
}: {
  /** Where it was sold: "Table 5", "Bar". */
  place: string;
  bill: BillResponse;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const row = 'flex justify-between gap-3 tabular-nums';
  const tips = bill.payments.reduce((s, p) => s + p.tipCents, 0);
  const client = useClient();
  const loc = useLocationId();
  const [sent, setSent] = useState(false);
  // On the receipt printer at the till when there is one; otherwise the browser prints this.
  const print = async () => {
    if (loc && bill.number !== null) {
      const r = await client.printReceipt(loc, bill.id).catch(() => null);
      if (r && r.printers > 0) return setSent(true);
    }
    window.print();
  };
  return (
    <section
      aria-label={t('tables:receipt.title')}
      className="receipt mx-auto mt-2 grid max-w-sm gap-2 rounded-[18px] bg-card p-4 text-[14.5px]"
    >
      <h2 className="text-center text-[17px] font-semibold">
        {bill.number === null
          ? t('tables:receipt.offline')
          : t('tables:receipt.number', { number: bill.number })}
      </h2>
      <p className="text-center text-[13px] text-soft">
        {place}
        {bill.closedAt && ` · ${new Date(bill.closedAt).toLocaleString('nl-NL')}`}
      </p>
      <div className="border-y border-dashed border-line py-2">
        {bill.lines.map((l, i) => (
          <p key={i} className={row}>
            <span>
              {l.quantity}× {l.name}
            </span>
            <span>{euro(l.quantity * l.unitCents)}</span>
          </p>
        ))}
      </div>
      <p className={`${row} text-[16px] font-semibold`}>
        <span>{t('tables:bill.total')}</span>
        <span>{euro(bill.totalCents)}</span>
      </p>
      {bill.vat.map((v) => (
        <p key={v.rate} className={`${row} text-[12.5px] text-soft`}>
          <span>{t('tables:receipt.vat', { rate: v.rate, net: euro(v.netCents) })}</span>
          <span>{euro(v.vatCents)}</span>
        </p>
      ))}
      <div className="border-t border-dashed border-line pt-2">
        {bill.payments.map((p, i) => (
          <div key={i}>
            <p className={row}>
              <span>{t(`tables:receipt.${p.method}`)}</span>
              <span>{euro(p.amountCents + p.tipCents)}</span>
            </p>
            {p.tenderedCents !== null && (
              <p className={`${row} text-[12.5px] text-soft`}>
                <span>{t('tables:receipt.change', { tendered: euro(p.tenderedCents) })}</span>
                <span>{euro(p.tenderedCents - p.amountCents - p.tipCents)}</span>
              </p>
            )}
          </div>
        ))}
        {tips > 0 && (
          <p className={`${row} text-[12.5px] text-soft`}>
            <span>{t('tables:receipt.tips')}</span>
            <span>{euro(tips)}</span>
          </p>
        )}
      </div>
      {sent && (
        <p role="status" className="text-center text-[13px] text-soft print:hidden">
          {t('tables:receipt.sent')}
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2 print:hidden">
        <button
          type="button"
          className="min-h-11 rounded-[13px] bg-mist font-semibold"
          onClick={() => void print()}
        >
          {t('tables:receipt.print')}
        </button>
        <button
          type="button"
          className="min-h-11 rounded-[13px] bg-brand font-semibold text-white"
          onClick={onClose}
        >
          {t('tables:receipt.done')}
        </button>
      </div>
    </section>
  );
}
