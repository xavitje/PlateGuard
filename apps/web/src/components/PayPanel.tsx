import type { BillResponse, PaymentInput } from '@plateguard/contracts';
import { changeFor, splitEqual } from '@plateguard/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { amountText, euro, toCents } from '../money';

const input =
  'min-h-11 w-full rounded-[11px] border border-line bg-raised px-3 text-[15px] tabular-nums';
const chip = 'min-h-10 rounded-full bg-mist px-3.5 text-[14px] font-semibold';

/**
 * Settling a bill: all of it, an equal part or what one seat had, in cash or by card (typed on
 * a separate terminal). Each payment is final; paid in full, the receipt shows. At the bar a
 * sale is paid at once, so it cannot be split.
 */
export function PayPanel({
  bill,
  splittable = true,
  onPay,
  onPaid,
}: {
  bill: Pick<BillResponse, 'lines' | 'totalCents' | 'paidCents'>;
  splittable?: boolean;
  /** Sends the payment; answers with the bill after it. */
  onPay: (body: PaymentInput) => Promise<BillResponse>;
  onPaid: (bill: BillResponse) => void;
}) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const due = bill.totalCents - bill.paidCents;
  // Paying in equal parts: how many parts are left, so each next part is filled in.
  const [parts, setParts] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [tip, setTip] = useState('');
  const [tendered, setTendered] = useState('');

  const amountCents = amount.trim()
    ? toCents(amount)
    : parts
      ? splitEqual(due, Math.min(parts, Math.max(due, 1)))[0]!
      : due;
  const tipCents = tip.trim() ? toCents(tip) : 0;
  const tenderedCents = tendered.trim() ? toCents(tendered) : null;
  const valid = amountCents !== null && amountCents > 0 && amountCents <= due && tipCents !== null;
  const change =
    valid && tenderedCents !== null ? changeFor(amountCents + tipCents, tenderedCents) : null;

  const seatTotals = new Map<number, number>();
  for (const l of bill.lines)
    if (l.seat !== null)
      seatTotals.set(l.seat, (seatTotals.get(l.seat) ?? 0) + l.quantity * l.unitCents);

  const submit = (method: 'CASH' | 'CARD') => {
    if (!valid) return;
    setPending(true);
    setFailed(false);
    onPay({
      method,
      amountCents,
      tipCents,
      ...(method === 'CASH' && tenderedCents !== null ? { tenderedCents } : {}),
    })
      .then((after) => {
        setAmount('');
        setTip('');
        setTendered('');
        setParts((p) => (p && p > 1 && !amount.trim() ? p - 1 : null));
        if (after.status === 'PAID') onPaid(after);
      })
      .catch(() => setFailed(true))
      .finally(() => setPending(false));
  };

  return (
    <>
      <h2 className="mx-1.5 mt-4 mb-2 text-[13px] font-semibold tracking-normal text-soft">
        {t('tables:pay.title')}
      </h2>
      <section
        aria-label={t('tables:pay.title')}
        className="grid gap-3 rounded-[18px] bg-card p-3.5"
      >
        <p className="flex items-baseline justify-between text-[16px] font-semibold">
          <span>{t('tables:pay.due')}</span>
          <span className="tabular-nums">{euro(due)}</span>
        </p>
        {splittable && (
          <div className="flex flex-wrap gap-2">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={parts === n}
                className={chip}
                onClick={() => {
                  setParts(n);
                  setAmount('');
                }}
              >
                {t('tables:pay.split', { parts: n })}
              </button>
            ))}
            {seatTotals.size > 1 &&
              [...seatTotals].map(([seat, cents]) => (
                <button
                  key={seat}
                  type="button"
                  className={chip}
                  onClick={() => {
                    setParts(null);
                    setAmount(amountText(Math.min(cents, due)));
                  }}
                >
                  {t('tables:pay.seat', { seat, amount: euro(cents) })}
                </button>
              ))}
          </div>
        )}
        {parts && !amount.trim() && (
          <p className="text-[13px] text-soft">{t('tables:pay.partsLeft', { parts })}</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {splittable && (
            <label className="grid gap-1 text-[13px] text-soft">
              {t('tables:pay.amount')}
              <input
                className={input}
                inputMode="decimal"
                placeholder={amountCents !== null ? amountText(amountCents) : ''}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          <label className="grid gap-1 text-[13px] text-soft">
            {t('tables:pay.tip')}
            <input
              className={input}
              inputMode="decimal"
              placeholder="0,00"
              value={tip}
              onChange={(e) => setTip(e.target.value)}
            />
          </label>
          <label className="grid gap-1 text-[13px] text-soft">
            {t('tables:pay.tendered')}
            <input
              className={input}
              inputMode="decimal"
              value={tendered}
              onChange={(e) => setTendered(e.target.value)}
            />
          </label>
          <p className="grid gap-1 text-[13px] text-soft" aria-live="polite">
            {t('tables:pay.change')}
            <b className="flex min-h-11 items-center text-[17px] text-ink tabular-nums">
              {change !== null ? euro(change) : '–'}
            </b>
          </p>
        </div>
        {amountCents !== null && amountCents > due && (
          <p role="alert" className="text-[13px] font-semibold text-red">
            {t('tables:pay.tooMuch', { due: euro(due) })}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-[13px] font-semibold text-red">
            {t('common:saveError')}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="min-h-12 rounded-[13px] bg-brand px-3 font-semibold text-white disabled:opacity-50"
            disabled={!valid || pending || (tenderedCents !== null && change === null)}
            onClick={() => submit('CASH')}
          >
            {t('tables:pay.cash', { amount: euro((amountCents ?? 0) + (tipCents ?? 0)) })}
          </button>
          <button
            type="button"
            className="min-h-12 rounded-[13px] bg-brand px-3 font-semibold text-white disabled:opacity-50"
            disabled={!valid || pending}
            onClick={() => submit('CARD')}
          >
            {t('tables:pay.card', { amount: euro((amountCents ?? 0) + (tipCents ?? 0)) })}
          </button>
        </div>
        <p className="text-[12.5px] text-soft">{t('tables:pay.cardHint')}</p>
      </section>
    </>
  );
}
