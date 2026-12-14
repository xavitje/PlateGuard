import type { TileColor } from '@plateguard/contracts';
import type { CSSProperties } from 'react';

const HUE: Record<Exclude<TileColor, 'brand'>, string> = {
  blue: '#3b82f6',
  amber: 'var(--pg-amber)',
  rose: '#e11d48',
  violet: '#7c3aed',
  slate: '#64748b',
};

/** A soft tile background in the group's colour; brand uses the theme's own soft tone. */
export function tileStyle(color: TileColor): CSSProperties {
  return color === 'brand'
    ? { background: 'var(--pg-brand-soft)' }
    : { background: `color-mix(in oklab, ${HUE[color]} 18%, var(--pg-card))` };
}
