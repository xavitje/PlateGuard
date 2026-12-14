import type { MenuResponse } from '@plateguard/contracts';
import { useTranslation } from 'react-i18next';
import { euro } from '../money';

type Drink = MenuResponse['drinks'][number];

/**
 * The drinks card: every drink, by category, at any hour. Drinks belong to no timed card and
 * no course, so they are always on offer at the table and at the bar.
 */
export function DrinkMenu({
  drinks,
  onAdd,
  large = false,
}: {
  drinks: Drink[];
  onAdd: (d: Drink) => void;
  large?: boolean;
}) {
  const { t } = useTranslation();
  const groups = new Map<string, Drink[]>();
  for (const d of drinks)
    groups.set(d.category ?? '', [...(groups.get(d.category ?? '') ?? []), d]);
  return (
    <section className="grid gap-3 rounded-[18px] bg-card p-3">
      {[...groups].map(([category, list]) => (
        <div key={category} className="grid gap-2">
          {groups.size > 1 && (
            <h3 className="px-1 text-[12.5px] font-semibold text-soft">
              {category || t('tables:drinks.other')}
            </h3>
          )}
          <div className="flex flex-wrap gap-2">
            {list.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onAdd(d)}
                aria-label={t('tables:drinks.add', {
                  name: d.name,
                  price: euro(d.priceCents ?? 0),
                })}
                className={`rounded-full bg-mist font-semibold ${
                  large ? 'min-h-12 px-4 text-[15px]' : 'min-h-11 px-3.5 text-[14px]'
                }`}
              >
                + {d.name} <span className="font-normal text-soft">{euro(d.priceCents ?? 0)}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
