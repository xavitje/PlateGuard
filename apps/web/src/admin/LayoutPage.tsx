import {
  arrangeCategories,
  TILE_COLORS,
  type LayoutGroup,
  type MenuLayout,
  type TileColor,
} from '@plateguard/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { categoryOf } from '../components/DishPicker';
import { tileStyle } from '../components/tileColor';
import { useMenu } from '../service/ServiceProvider';
import { PageHeader } from '../shell/TabsLayout';
import { useAdmin, useAdminSave } from './hooks';
import { button, input, primary, primarySoft, SaveError } from './ui';

/** Swaps item i with its neighbour; out of range leaves the list as it is. */
function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/**
 * Beheer > Menu > Indeling: how the order screens at the table and the bar look. The owner makes
 * groups (Eten, Dranken, Cocktails...), gives each a colour, and puts the categories in them in
 * the order the staff should see them. Categories come from the dishes and drinks themselves.
 */
export function LayoutPage() {
  const { t } = useTranslation();
  const dishes = useAdmin('dishes').data;
  const menu = useMenu().data;
  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader title={t('admin:nav.layout')} description={t('admin:layout.intro')} />
      {dishes && menu ? (
        <LayoutForm
          stored={menu.layout}
          categories={dishes.map((d) => ({ name: categoryOf(t, d, d.drink), drink: d.drink }))}
        />
      ) : (
        <p className="text-soft">{t('common:loading')}</p>
      )}
    </div>
  );
}

function LayoutForm({
  stored,
  categories,
}: {
  stored: MenuLayout | null;
  categories: { name: string; drink: boolean }[];
}) {
  const { t } = useTranslation();
  const names = {
    food: t('tables:pick.food'),
    drinks: t('tables:pick.drinks'),
    other: t('tables:pick.otherGroup'),
  };
  // Starts from what the screens show now, so every category is already in a group.
  const [groups, setGroups] = useState<LayoutGroup[]>(() =>
    arrangeCategories(stored, categories, names),
  );
  const [saved, setSaved] = useState(false);
  const save = useAdminSave((c, l, body: MenuLayout) => c.saveMenuLayout(l, body));
  const change = (next: LayoutGroup[]) => {
    setSaved(false);
    setGroups(next);
  };
  const edit = (i: number, patch: Partial<LayoutGroup>) =>
    change(groups.map((g, k) => (k === i ? { ...g, ...patch } : g)));
  const placed = new Set(groups.flatMap((g) => g.categories));
  const loose = [...new Set(categories.map((c) => c.name))].filter((c) => !placed.has(c));
  const moveTo = (category: string, to: number) =>
    change(
      groups.map((g, k) => ({
        ...g,
        categories:
          k === to
            ? [...g.categories.filter((c) => c !== category), category]
            : g.categories.filter((c) => c !== category),
      })),
    );
  const submit = (layout: MenuLayout) =>
    save.mutate([layout], {
      onSuccess: (r) => {
        setGroups(arrangeCategories(r, categories, names));
        setSaved(true);
      },
    });
  const small = `${button} min-h-11 min-w-9 px-2`;

  return (
    <>
      {groups.map((g, i) => (
        <section
          key={i}
          aria-label={g.name || t('admin:layout.group', { n: i + 1 })}
          className="grid gap-3 rounded-[16px] bg-card p-4 shadow-card"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="size-8 shrink-0 rounded-[10px]"
              style={tileStyle(g.color)}
            />
            <input
              className={`${input} flex-1`}
              aria-label={t('admin:layout.name')}
              maxLength={60}
              value={g.name}
              onChange={(e) => edit(i, { name: e.target.value })}
            />
            <select
              className={`${input} w-auto`}
              aria-label={t('admin:layout.color')}
              value={g.color}
              onChange={(e) => edit(i, { color: e.target.value as TileColor })}
            >
              {TILE_COLORS.map((c) => (
                <option key={c} value={c}>
                  {t(`admin:layout.colors.${c}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={small}
              aria-label={t('admin:layout.groupUp', { name: g.name })}
              disabled={i === 0}
              onClick={() => change(move(groups, i, -1))}
            >
              ↑
            </button>
            <button
              type="button"
              className={small}
              aria-label={t('admin:layout.groupDown', { name: g.name })}
              disabled={i === groups.length - 1}
              onClick={() => change(move(groups, i, 1))}
            >
              ↓
            </button>
            <button
              type="button"
              className={small}
              onClick={() => change(groups.filter((_, k) => k !== i))}
            >
              {t('admin:layout.remove')}
            </button>
          </div>
          {g.categories.length === 0 && (
            <p className="text-sm text-soft">{t('admin:layout.empty')}</p>
          )}
          <ul className="grid gap-1.5">
            {g.categories.map((c, j) => (
              <li key={c} className="flex items-center gap-2 rounded-[10px] bg-bg px-3 py-1.5">
                <span className="flex-1 text-base font-medium">{c}</span>
                <button
                  type="button"
                  className={small}
                  aria-label={t('admin:layout.up', { name: c })}
                  disabled={j === 0}
                  onClick={() => edit(i, { categories: move(g.categories, j, -1) })}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={small}
                  aria-label={t('admin:layout.down', { name: c })}
                  disabled={j === g.categories.length - 1}
                  onClick={() => edit(i, { categories: move(g.categories, j, 1) })}
                >
                  ↓
                </button>
                <MoveTo groups={groups} current={i} category={c} onMove={moveTo} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {loose.length > 0 && (
        <section
          aria-labelledby="loose-title"
          className="grid gap-2 rounded-[16px] bg-card p-4 shadow-card"
        >
          <h2 id="loose-title" className="text-[17px] font-semibold">
            {t('admin:layout.loose')}
          </h2>
          <p className="text-sm text-soft">{t('admin:layout.looseHint')}</p>
          <ul className="grid gap-1.5">
            {loose.map((c) => (
              <li key={c} className="flex items-center gap-2 rounded-[10px] bg-bg px-3 py-1.5">
                <span className="flex-1 text-base font-medium">{c}</span>
                <MoveTo groups={groups} current={-1} category={c} onMove={moveTo} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={primarySoft}
          disabled={groups.length >= 20}
          onClick={() =>
            change([
              ...groups,
              { name: t('admin:layout.newGroup'), color: 'brand', categories: [] },
            ])
          }
        >
          {t('admin:layout.add')}
        </button>
        <span className="flex-1" />
        <button type="button" className={button} onClick={() => submit({ groups: [] })}>
          {t('admin:layout.reset')}
        </button>
        <button
          type="button"
          className={primary}
          disabled={save.isPending || groups.some((g) => !g.name.trim())}
          onClick={() => submit({ groups: groups.map((g) => ({ ...g, name: g.name.trim() })) })}
        >
          {t('admin:layout.save')}
        </button>
      </div>
      <p role="status" className="text-sm text-soft">
        {saved ? t('admin:layout.saved') : ''}
      </p>
      <SaveError error={save.error} />
    </>
  );
}

function MoveTo({
  groups,
  current,
  category,
  onMove,
}: {
  groups: LayoutGroup[];
  current: number;
  category: string;
  onMove: (category: string, to: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <select
      className={`${input} min-h-11 w-auto text-sm`}
      aria-label={t('admin:layout.moveTo', { name: category })}
      value={current}
      onChange={(e) => onMove(category, Number(e.target.value))}
    >
      {current < 0 && <option value={-1}>{t('admin:layout.pick')}</option>}
      {groups.map((g, k) => (
        <option key={k} value={k}>
          {g.name || t('admin:layout.group', { n: k + 1 })}
        </option>
      ))}
    </select>
  );
}
