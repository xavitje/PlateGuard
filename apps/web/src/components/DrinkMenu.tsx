import { arrangeCategories, type MenuLayout, type MenuResponse } from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { euro } from '../money';
import { ChevronLeft } from './icons';
import { tileStyle } from './tileColor';

type Drink = MenuResponse['drinks'][number];

/**
 * The drinks card at the bar, as a till grid: categories first, then the drinks of one. A tap on
 * a drink adds it and the grid stays in that category for the next one. Categories follow the
 * owner's layout, in the colour of their group; the bar has only drinks, so no group level.
 */
export function DrinkMenu({
  drinks,
  layout = null,
  onAdd,
}: {
  drinks: Drink[];
  layout?: MenuLayout | null;
  onAdd: (d: Drink) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const categoryOf = (d: Drink) => d.category ?? t('tables:drinks.other');
  const arranged = arrangeCategories(
    layout,
    drinks.map((d) => ({ name: categoryOf(d), drink: true })),
    { food: '', drinks: '', other: '' },
  );
  const groups = new Map(
    arranged.flatMap((g) =>
      g.categories.map(
        (c) => [c, { color: g.color, list: drinks.filter((d) => categoryOf(d) === c) }] as const,
      ),
    ),
  );
  // One category: straight to the drinks.
  const category = groups.size === 1 ? [...groups.keys()][0]! : open;
  const tile =
    'press grid min-h-[88px] content-between gap-1.5 rounded-2xl p-3 text-left shadow-sm';
  return (
    <section className="rounded-[18px] bg-card/60 p-0.5">
      <nav aria-label={t('tables:pick.path')} className="mb-2 flex flex-wrap items-center gap-1">
        {category && groups.size > 1 && (
          <button
            type="button"
            onClick={() => setOpen(null)}
            className="inline-flex min-h-9 items-center gap-0.5 pr-2 text-[14px] font-semibold text-brand-ink"
          >
            <ChevronLeft width={18} height={18} />
            {t('tables:pick.categories')}
          </button>
        )}
        <span className="text-[14px] font-semibold">{category ?? t('tables:pick.categories')}</span>
      </nav>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {category
          ? (groups.get(category)?.list ?? []).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onAdd(d)}
                aria-label={t('tables:drinks.add', {
                  name: d.name,
                  price: euro(d.priceCents ?? 0),
                })}
                className={`${tile} bg-card`}
              >
                <b className="text-[15px] leading-snug font-semibold">{d.name}</b>
                <span className="text-[13px] text-soft tabular-nums">
                  {euro(d.priceCents ?? 0)}
                </span>
              </button>
            ))
          : [...groups].map(([c, { color, list }]) => (
              <button
                key={c}
                type="button"
                onClick={() => setOpen(c)}
                style={tileStyle(color)}
                className={tile}
              >
                <b className="text-[16px] leading-snug font-semibold text-brand-ink">{c}</b>
                <span className="text-[12.5px] text-soft">
                  {t('tables:pick.drinkCount', { count: list.length })}
                </span>
              </button>
            ))}
      </div>
    </section>
  );
}
