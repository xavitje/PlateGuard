import type { BillResponse, PaymentInput } from '@plateguard/contracts';
import { changeFor, splitEqual } from '@plateguard/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { button, Field, input, primary, primarySoft } from '../admin/ui';
import { amountText, euro, toCents } from '../money';
import { Keypad, typeAmount } from './Keypad';
import { segmentItem, segmentTrack } from './segment';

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

  const now = (amountCents ?? 0) + (tipCents ?? 0);
  const roundUp = (to: number) => Math.ceil(now / to) * to;
  const upTo = Math.ceil((amountCents ?? 0) / 500) * 500;
  const tips = [...new Set([0, 200, 500, upTo - (amountCents ?? 0)])];
  const seatPaid = (cents: number) => amount === amountText(Math.min(cents, due));

  const problems = (
    <>
      {amountCents !== null && amountCents > due && (
        <p role="alert" className="text-sm font-semibold text-red">
          {t('tables:pay.tooMuch', { due: euro(due) })}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-sm font-semibold text-red">
          {t('common:saveError')}
        </p>
      )}
    </>
  );
  const card = (
    <button
      type="button"
      className={`${primary} min-h-16 w-full text-[19px]!`}
      disabled={!valid || pending}
      onClick={() => submit('CARD')}
    >
      {t('tables:pay.card', { amount: euro(now) })}
    </button>
  );
  const cash = (
    <button
      type="button"
      className={`${splittable ? primarySoft : button} min-h-16 w-full text-[19px]!`}
      disabled={!valid || pending || (tenderedCents !== null && change === null)}
      onClick={() => submit('CASH')}
    >
      {t('tables:pay.cash', { amount: euro(now) })}
    </button>
  );
  const tipField = (
    <Field label={t('tables:pay.tip')}>
      <input
        className={`${input} tabular-nums`}
        inputMode="decimal"
        placeholder="0,00"
        value={tip}
        onChange={(e) => setTip(e.target.value)}
      />
    </Field>
  );
  const changeLine = (
    <p
      className="flex items-baseline justify-between text-[22px] font-bold tabular-nums"
      aria-live="polite"
    >
      <span>
        {tenderedCents !== null && change === null ? t('tables:pay.short') : t('tables:pay.change')}
      </span>
      <span>
        {change !== null
          ? euro(change)
          : tenderedCents !== null
            ? euro(Math.max(0, now - tenderedCents))
            : '–'}
      </span>
    </p>
  );

  // At the bar the order beside it shows the total: only the tip, the cash and the two buttons.
  if (!splittable)
    return (
      <section aria-label={t('tables:pay.title')} className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          {tipField}
          <Field label={t('tables:pay.tendered')}>
            <input
              className={`${input} tabular-nums`}
              inputMode="decimal"
              value={tendered}
              onChange={(e) => setTendered(e.target.value)}
            />
          </Field>
        </div>
        {tenderedCents !== null && changeLine}
        {problems}
        {card}
        {cash}
        <p className="text-sm text-soft">{t('tables:pay.cardHint')}</p>
      </section>
    );

  return (
    <section
      aria-label={t('tables:pay.title')}
      className="grid content-start gap-7 md:grid-cols-2 lg:min-h-0 lg:content-stretch lg:overflow-y-auto"
    >
      <div className="flex flex-col gap-6">
        <div className="grid gap-2">
          <h3 className="font-semibold">{t('tables:pay.who')}</h3>
          <div className={segmentTrack}>
            <button
              type="button"
              aria-pressed={!parts && !amount.trim()}
              className={segmentItem(!parts && !amount.trim())}
              onClick={() => {
                setParts(null);
                setAmount('');
              }}
            >
              {t(bill.paidCents > 0 ? 'tables:pay.rest' : 'tables:pay.all')}
            </button>
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={parts === n && !amount.trim()}
                className={segmentItem(parts === n && !amount.trim())}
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
                  aria-pressed={seatPaid(cents)}
                  className={segmentItem(seatPaid(cents))}
                  onClick={() => {
                    setParts(null);
                    setAmount(amountText(Math.min(cents, due)));
                  }}
                >
                  {t('tables:pay.seat', { seat, amount: euro(cents) })}
                </button>
              ))}
          </div>
          {parts && !amount.trim() && (
            <p className="text-sm text-soft">{t('tables:pay.partsLeft', { parts })}</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('tables:pay.amount')}>
            <input
              className={`${input} tabular-nums`}
              inputMode="decimal"
              placeholder={amountCents !== null ? amountText(amountCents) : ''}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          {tipField}
        </div>
        <div className={segmentTrack}>
          {tips.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={tipCents === c}
              className={segmentItem(tipCents === c)}
              onClick={() => setTip(c ? amountText(c) : '')}
            >
              {c === 0
                ? t('tables:pay.noTip')
                : c === upTo - (amountCents ?? 0)
                  ? t('tables:pay.tipTo', { amount: euro(upTo) })
                  : euro(c)}
            </button>
          ))}
        </div>
        <div className="mt-auto grid gap-3">
          <div>
            <p className="text-soft">{t('tables:pay.now')}</p>
            <p
              className="text-[clamp(48px,5.4vw,96px)] leading-[1.05] font-bold tracking-[-0.04em] tabular-nums"
              aria-live="polite"
            >
              {euro(now)}
            </p>
            {(amountCents ?? 0) < due && (
              <p className="text-soft tabular-nums">
                {t('tables:pay.due')}: {euro(due)}
              </p>
            )}
          </div>
          {problems}
          {card}
          <p className="text-sm text-soft">{t('tables:pay.cardHint')}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <label className="grid gap-2 font-semibold">
          {t('tables:pay.tendered')}
          <input
            className={`${input} min-h-16 text-right text-[32px] font-bold tabular-nums`}
            inputMode="decimal"
            placeholder="0,00"
            value={tendered}
            onChange={(e) => setTendered(e.target.value)}
          />
        </label>
        <div className={segmentTrack}>
          {[...new Set([now, roundUp(1000), roundUp(5000)])].map((c, i) => (
            <button
              key={c}
              type="button"
              className={`${segmentItem(false)} flex-1`}
              onClick={() => setTendered(amountText(c))}
            >
              {i === 0 ? t('tables:pay.exact') : euro(c)}
            </button>
          ))}
        </div>
        <Keypad onKey={(k) => setTendered(typeAmount(tendered, k))} />
        {changeLine}
        <div className="mt-auto">{cash}</div>
      </div>
    </section>
  );
}
