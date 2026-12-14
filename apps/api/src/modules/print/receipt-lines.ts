import type { BillResponse } from '@plateguard/contracts';
import type { TicketLine } from '../../integrations/core/ticket-document.js';
import { KITCHEN_TIME_ZONE } from './ticket-lines.js';

type T = (key: string, values?: Record<string, unknown>) => string;

/**
 * A paid bill on the receipt printer: the same receipt as on screen, in the location's own
 * language, with the restaurant's name and address on top.
 */
export function receiptLines(
  bill: BillResponse & { label: string },
  place: { name: string; address: string | null },
  { t, locale }: { t: T; locale: string },
): TicketLine[] {
  // A printer has no non-breaking space in its font.
  const euro = (cents: number) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' })
      .format(cents / 100)
      .replace(/\s/g, ' ');
  const when = bill.closedAt
    ? new Intl.DateTimeFormat(locale, {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: KITCHEN_TIME_ZONE,
      }).format(new Date(bill.closedAt))
    : '';
  const tips = bill.payments.reduce((s, p) => s + p.tipCents, 0);
  const text = (s: string, bold = false): TicketLine => ({ kind: 'text', text: s, bold });
  const pair = (left: string, right: string, bold = false): TicketLine => ({
    kind: 'pair',
    left,
    right,
    bold,
  });
  return [
    { kind: 'title', text: place.name },
    ...(place.address ? [text(place.address)] : []),
    { kind: 'rule' },
    text(t('tables:receipt.number', { number: bill.number ?? '' }), true),
    text(
      [bill.label === 'Bar' ? bill.label : t('tables:table', { label: bill.label }), when]
        .filter(Boolean)
        .join(' · '),
    ),
    { kind: 'rule' },
    ...bill.lines.map((l) => pair(`${l.quantity}x ${l.name}`, euro(l.quantity * l.unitCents))),
    { kind: 'rule' },
    pair(t('tables:bill.total'), euro(bill.totalCents), true),
    ...bill.vat.map((v) =>
      pair(t('tables:receipt.vat', { rate: v.rate, net: euro(v.netCents) }), euro(v.vatCents)),
    ),
    { kind: 'rule' },
    ...bill.payments.flatMap((p) => [
      pair(t(`tables:receipt.${p.method}`), euro(p.amountCents + p.tipCents)),
      ...(p.tenderedCents !== null
        ? [
            pair(
              t('tables:receipt.change', { tendered: euro(p.tenderedCents) }),
              euro(p.tenderedCents - p.amountCents - p.tipCents),
            ),
          ]
        : []),
    ]),
    ...(tips > 0 ? [pair(t('tables:receipt.tips'), euro(tips))] : []),
    { kind: 'feed' },
  ];
}
