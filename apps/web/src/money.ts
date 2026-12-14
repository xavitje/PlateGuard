export const euro = (cents: number) =>
  (cents / 100).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });

/** "12,50" or "12.5" typed by a person, in cents; null when it is no amount. */
export function toCents(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

/** Cents as the person would type them back: 1250 → "12,50". */
export const amountText = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
