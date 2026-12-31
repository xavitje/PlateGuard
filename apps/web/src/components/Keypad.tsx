import { useTranslation } from 'react-i18next';
import { amountText, toCents } from '../money';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];
/** € 99.999,99 is more than any till holds: longer is a mistake. */
const MAX_CENTS = 9_999_999;

/** The amount text after a key: digits fill up from the cents, as on a till. */
export function typeAmount(text: string, key: string): string {
  const cents = toCents(text) ?? 0;
  const next = key === '⌫' ? Math.floor(cents / 10) : Number(`${cents}${key}`);
  if (next > MAX_CENTS) return text;
  return next === 0 && key === '⌫' ? '' : amountText(next);
}

/** Big keys for a till screen, next to a field that can also be typed in. */
export function Keypad({ onKey, digits }: { onKey: (key: string) => void; digits?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('tables:pay.keypad')} className="grid grid-cols-3 gap-2">
      {KEYS.map((k) =>
        // A PIN has no use for "00".
        digits && k === '00' ? (
          <span key={k} />
        ) : (
          <button
            key={k}
            type="button"
            aria-label={k === '⌫' ? t('tables:pay.erase') : k}
            onClick={() => onKey(k)}
            className="press min-h-14 rounded-[10px] bg-card text-2xl font-semibold tabular-nums shadow-[inset_0_0_0_1px_var(--pg-line-strong)] hover:bg-hover active:bg-brand-soft [@media(max-height:760px)]:min-h-11"
          >
            {k}
          </button>
        ),
      )}
    </div>
  );
}
