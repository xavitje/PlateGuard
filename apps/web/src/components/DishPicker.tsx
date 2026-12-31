import {
  arrangeCategories,
  cardAt,
  type LayoutGroup,
  type MenuCard,
  type MenuDish,
  type MenuLayout,
  type MenuResponse,
} from '@plateguard/contracts';
import {
  assess,
  assessDrink,
  drinkDish,
  normalizeLabel,
  type Assessment,
  type Choice,
  type Component,
  type GuestAllergy,
} from '@plateguard/domain';
import { useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { AssessmentDetails } from './AssessmentDetails';
import { ChevronLeft } from './icons';
import { OutcomeBadge } from './OutcomeBadge';
import { segmentItem, segmentTrack } from './segment';
import { tileStyle } from './tileColor';
import { euro } from '../money';
import { button, input, primary } from '../admin/ui';

type Mode = 'grid' | 'list';
const MODE_KEY = 'pg.dishPicker';

function readMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}
function saveMode(mode: Mode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
}

interface Props {
  title: string;
  dishes: MenuDish[];
  /** The seat has allergies: show each dish's outcome. */
  judged: boolean;
  verdictOf: (dishId: string) => Assessment;
  /** The seat's allergies, to judge the waiter's changes live. */
  guest: GuestAllergy[];
  /** With a note when the waiter confirmed a "do not serve" dish, and the changes they picked. */
  onOrder: (dish: MenuDish, note?: string, choices?: Choice[]) => void;
  /** Breakfast, lunch, dinner: with more than one, tabs, opening on the card that applies now. */
  cards?: MenuCard[];
  /** The drinks card: on every card, as its own categories after the food, judged like dishes. */
  drinks?: MenuResponse['drinks'];
  onDrink?: (drinkId: string) => void;
  /** How the owner groups and orders the categories (Admin › Menu › Layout). */
  layout?: MenuLayout | null;
}

/** Drinks sit after every course; a drink is shown and judged like a dish, but never adapted. */
const DRINK_COURSE = 99;
const isDrink = (d: MenuDish) => d.course === DRINK_COURSE;

/** The category a dish is listed under: its own, else its course; a drink without one: "Other". */
export function categoryOf(
  t: TFunction,
  d: { category: string | null; course: number },
  drink: boolean,
) {
  return (
    d.category ??
    (drink
      ? t('tables:drinks.other')
      : d.course >= 1 && d.course <= 3
        ? t(`tables:pick.course.${d.course}`)
        : t('tables:pick.course.other', { course: d.course }))
  );
}

/** The parts of a dish the waiter can leave off or swap, as set in Recipes. */
export function adjustable(dish: MenuDish): Component[] {
  return dish.components.filter((c) => !c.premixed && (c.omittable || c.substitutions.length > 0));
}

/**
 * Choosing a dish for a seat, two ways the waiter can switch between and the device remembers:
 * - a list with a search bar and filters per category, everything one tap from ordering;
 * - a till-style grid: categories, then subcategories when there are any, then the dishes. A
 *   tap on a dish orders it and the grid stays in that category for the next one.
 * Without categories set in Recipes, dishes are grouped by course. A dish that must not be
 * served to this guest is only ordered after the waiter confirms it and says why, or changes it
 * (leave a part off, swap it) until it is safe.
 */
export function DishPicker({
  title,
  dishes: all,
  judged,
  verdictOf,
  guest,
  onOrder,
  cards = [],
  drinks = [],
  onDrink,
  layout = null,
}: Props) {
  const { t } = useTranslation();
  const [cardId, setCardId] = useState(
    () => cardAt(cards, new Date().toTimeString().slice(0, 5))?.id,
  );
  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  const food = card ? card.dishIds.flatMap((id) => all.filter((d) => d.id === id)) : all;
  const dishes = [
    ...food,
    // Shaped like a dish so both views list and judge it.
    ...drinks.map(
      (d) =>
        ({
          ...drinkDish(d),
          course: DRINK_COURSE,
          category: d.category,
          subcategory: null,
          priceCents: d.priceCents,
        }) as unknown as MenuDish,
    ),
  ];
  // A drink is judged here: it is on no published card, so the page has no verdict for it.
  const drinkVerdicts = new Map(drinks.map((d) => [d.id, assessDrink(d, guest)]));
  const verdict = (id: string) => drinkVerdicts.get(id) ?? verdictOf(id);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>(readMode);
  const [added, setAdded] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ dish: MenuDish; choices?: Choice[] } | null>(null);
  const [adjusting, setAdjusting] = useState<MenuDish | null>(null);
  const groupOf = (d: MenuDish) => categoryOf(t, d, isDrink(d));
  // Food in course order, then drinks; the owner's layout reorders and regroups them.
  const arranged = arrangeCategories(
    layout,
    [...dishes]
      .sort((a, b) => a.course - b.course)
      .map((d) => ({ name: groupOf(d), drink: isDrink(d) })),
    {
      food: t('tables:pick.food'),
      drinks: t('tables:pick.drinks'),
      other: t('tables:pick.otherGroup'),
    },
  );
  const place = (d: MenuDish, note?: string, choices?: Choice[]) => {
    onOrder(d, note, choices?.length ? choices : undefined);
    setAdded(d.name);
  };
  const order = (d: MenuDish, choices?: Choice[]) => {
    if (isDrink(d)) {
      // No kitchen can adapt a drink: one with the guest's allergen is not rung up at all.
      if (judged && verdict(d.id).outcome === 'DO_NOT_SERVE') {
        setBlocked(d.name);
        return;
      }
      setBlocked(null);
      onDrink?.(d.id);
      setAdded(d.name);
      return;
    }
    const outcome = choices ? assess({ dish: d, guest, choices }).outcome : verdictOf(d.id).outcome;
    if (judged && outcome === 'DO_NOT_SERVE') setConfirming({ dish: d, choices });
    else place(d, undefined, choices);
  };
  const choose = (m: Mode) => {
    setMode(m);
    saveMode(m);
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold">{title}</h2>
        <div
          role="group"
          aria-label={t('tables:pick.view')}
          className="flex overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)]"
        >
          {(['list', 'grid'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => choose(m)}
              className={`min-h-11 px-4 text-sm font-semibold ${mode === m ? 'bg-green text-on-green' : 'text-soft'}`}
            >
              {t(`tables:pick.${m}`)}
            </button>
          ))}
        </div>
      </div>
      {cards.length > 1 && (
        <div role="tablist" aria-label={t('tables:pick.cards')} className={`${segmentTrack} mb-3`}>
          {cards.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={c.id === card?.id}
              className={segmentItem(c.id === card?.id)}
              onClick={() => setCardId(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {added ? t('tables:pick.added', { dish: added }) : ''}
      </p>
      {blocked && (
        <p role="alert" className="mb-3 rounded-[10px] bg-red/10 p-3 font-semibold text-red">
          {t('tables:drinks.notSafe', { name: blocked })}
        </p>
      )}
      {mode === 'list' ? (
        <DishList
          dishes={dishes}
          judged={judged}
          verdictOf={verdict}
          groupOf={groupOf}
          arranged={arranged}
          onOrder={order}
          // Only for a guest with allergies: the change goes to the kitchen on the allergy ticket.
          onAdjust={judged ? setAdjusting : undefined}
        />
      ) : (
        <DishGrid
          dishes={dishes}
          judged={judged}
          verdictOf={verdict}
          groupOf={groupOf}
          arranged={arranged}
          onOrder={order}
          added={added}
        />
      )}
      {confirming && (
        <ConfirmDoNotServe
          dish={confirming.dish}
          onCancel={() => setConfirming(null)}
          onAdjust={
            adjustable(confirming.dish).length > 0
              ? () => {
                  setAdjusting(confirming.dish);
                  setConfirming(null);
                }
              : undefined
          }
          onConfirm={(note) => {
            place(confirming.dish, note, confirming.choices);
            setConfirming(null);
          }}
        />
      )}
      {adjusting && (
        <AdjustDish
          dish={adjusting}
          guest={guest}
          onCancel={() => setAdjusting(null)}
          onOrder={(choices) => {
            setAdjusting(null);
            order(adjusting, choices);
          }}
        />
      )}
    </>
  );
}

/**
 * Ordering a dish the guest must not have: the waiter confirms it and writes why. The kitchen
 * still gets it as "do not serve", with the note on the ticket; the note is in the audit trail.
 */
function ConfirmDoNotServe({
  dish,
  onCancel,
  onAdjust,
  onConfirm,
}: {
  dish: MenuDish;
  onCancel: () => void;
  /** Offered when the dish has parts the waiter can leave off or swap. */
  onAdjust?: () => void;
  onConfirm: (note: string) => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  const ok = note.trim().length > 0;
  return (
    <div
      className="fixed inset-0 z-50 grid items-end bg-black/40 p-3 sm:place-items-center"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <form
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dns-title"
        aria-describedby="dns-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onConfirm(note.trim());
        }}
        className="grid w-full max-w-md gap-3 rounded-[16px] bg-card p-5 shadow-xl"
      >
        <OutcomeBadge outcome="DO_NOT_SERVE" />
        <h2 id="dns-title" className="text-[22px] leading-tight font-bold">
          {t('tables:confirmStop.title', { dish: dish.name })}
        </h2>
        <p id="dns-body" className="text-base text-soft">
          {t('tables:confirmStop.body')}
        </p>
        {onAdjust && (
          <button type="button" onClick={onAdjust} className={primary}>
            {t('tables:adjust.instead')}
          </button>
        )}
        <label className="grid gap-1.5 text-sm font-semibold">
          {t('tables:confirmStop.note')}
          <textarea
            ref={field}
            required
            maxLength={300}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('tables:confirmStop.placeholder')}
            className="rounded-[10px] border border-line-strong bg-bg px-3 py-2 text-base font-normal"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={button}>
            {t('tables:confirmStop.cancel')}
          </button>
          <button
            type="submit"
            disabled={!ok}
            className="press min-h-11 rounded-[10px] bg-red px-4 text-base font-semibold text-white disabled:opacity-40"
          >
            {t('tables:confirmStop.confirm')}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * The waiter changes the dish while ordering: per part "as on the menu", "without", or a swap set
 * in Recipes. The engine judges the plate again with every tap, so the waiter sees right away
 * whether it is safe now. Untouched parts are still changed by the engine where it must.
 */
function AdjustDish({
  dish,
  guest,
  onCancel,
  onOrder,
}: {
  dish: MenuDish;
  guest: GuestAllergy[];
  onCancel: () => void;
  onOrder: (choices: Choice[]) => void;
}) {
  const { t } = useTranslation();
  const [choices, setChoices] = useState<Choice[]>([]);
  const result = assess({ dish, guest, choices });
  // Leaving a part off that is not made separately is not enough for a severe allergy.
  const omitRefused = result.reasons.some(
    (r) =>
      r.code === 'CONTAINS_UNRESOLVED' &&
      choices.some((c) => c.action === 'OMIT' && c.componentId === r.componentId),
  );
  const pick = (componentId: string, choice: Choice | null) =>
    setChoices((all) => [
      ...all.filter((c) => c.componentId !== componentId),
      ...(choice ? [choice] : []),
    ]);
  return (
    <div
      className="fixed inset-0 z-50 grid items-end bg-black/40 p-3 sm:place-items-center"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-title"
        onSubmit={(e) => {
          e.preventDefault();
          onOrder(choices);
        }}
        className="grid max-h-[90dvh] w-full max-w-md gap-3 overflow-y-auto rounded-[16px] bg-card p-5 shadow-xl"
      >
        <h2 id="adjust-title" className="text-[22px] leading-tight font-bold">
          {t('tables:adjust.title', { dish: dish.name })}
        </h2>
        {adjustable(dish).map((c) => {
          const current = choices.find((x) => x.componentId === c.id);
          const options: { key: string; label: string; choice: Choice | null }[] = [
            { key: 'menu', label: t('tables:adjust.asMenu'), choice: null },
            ...(c.omittable
              ? [
                  {
                    key: 'omit',
                    label: t('tables:adjust.without'),
                    choice: { componentId: c.id, action: 'OMIT' as const },
                  },
                ]
              : []),
            ...c.substitutions.map((s) => ({
              key: s.replacement.id,
              label: s.replacement.name,
              choice: {
                componentId: c.id,
                action: 'SUBSTITUTE' as const,
                substituteId: s.replacement.id,
              },
            })),
          ];
          const active = (o: (typeof options)[number]) =>
            o.choice === null
              ? !current
              : current?.action === o.choice.action &&
                current.substituteId === o.choice.substituteId;
          return (
            <fieldset key={c.id} className="grid gap-1.5">
              <legend className="mb-1.5 text-sm font-semibold">{c.name}</legend>
              <div className={segmentTrack}>
                {options.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    aria-pressed={active(o)}
                    onClick={() => pick(c.id, o.choice)}
                    className={segmentItem(active(o))}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </fieldset>
          );
        })}
        <div
          role="status"
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-1 rounded-[10px] bg-bg p-3"
        >
          <span className="text-sm font-semibold">{t('tables:adjust.verdict')}</span>
          {guest.length > 0 ? <OutcomeBadge outcome={result.outcome} /> : <span />}
          <AssessmentDetails result={result} dish={dish} />
          {omitRefused && (
            <span className="col-span-full text-sm text-soft">
              {t('tables:adjust.omitNotEnough')}
            </span>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={button}>
            {t('tables:confirmStop.cancel')}
          </button>
          <button type="submit" className={primary}>
            {t('tables:order')}
          </button>
        </div>
      </form>
    </div>
  );
}

type Inner = Omit<Props, 'title' | 'guest' | 'onOrder' | 'layout'> & {
  groupOf: (d: MenuDish) => string;
  arranged: LayoutGroup[];
  onOrder: (dish: MenuDish) => void;
  onAdjust?: (dish: MenuDish) => void;
};

/** The dishes per category, in the order of the arranged groups. */
function groups(dishes: MenuDish[], groupOf: (d: MenuDish) => string, arranged: LayoutGroup[]) {
  return arranged
    .flatMap((g) => g.categories)
    .map((c) => [c, dishes.filter((d) => groupOf(d) === c)] as const)
    .filter(([, list]) => list.length > 0);
}

function DishList({ dishes, judged, verdictOf, groupOf, arranged, onOrder, onAdjust }: Inner) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [hideStop, setHideStop] = useState(false);
  const all = groups(dishes, groupOf, arranged);
  const q = normalizeLabel(query);
  const shown = all
    .filter(([g]) => !group || g === group)
    .map(
      ([g, list]) =>
        [
          g,
          list.filter(
            (d) =>
              (!q || normalizeLabel(`${d.name} ${d.subcategory ?? ''}`).includes(q)) &&
              (!hideStop || !judged || verdictOf(d.id).outcome !== 'DO_NOT_SERVE'),
          ),
        ] as const,
    )
    .filter(([, list]) => list.length > 0);
  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('tables:pick.search')}
        aria-label={t('tables:pick.search')}
        className={`${input} mb-3`}
      />
      <div role="group" aria-label={t('tables:pick.filter')} className={`${segmentTrack} mb-4`}>
        <button
          type="button"
          aria-pressed={group === null}
          onClick={() => setGroup(null)}
          className={segmentItem(group === null)}
        >
          {t('tables:pick.all')}
        </button>
        {all.map(([g]) => (
          <button
            key={g}
            type="button"
            aria-pressed={group === g}
            onClick={() => setGroup(group === g ? null : g)}
            className={segmentItem(group === g)}
          >
            {g}
          </button>
        ))}
        {judged && (
          <button
            type="button"
            aria-pressed={hideStop}
            onClick={() => setHideStop(!hideStop)}
            className={segmentItem(hideStop)}
          >
            {t('tables:pick.hideStop')}
          </button>
        )}
      </div>
      {shown.length === 0 && <p className="py-3 text-soft">{t('tables:pick.none')}</p>}
      {shown.map(([g, list]) => (
        <section key={g} className="mb-6">
          <h3 className="mb-2 font-semibold">{g}</h3>
          <div className={tiles}>
            {list.map((dish) => {
              const result = judged ? verdictOf(dish.id) : null;
              return (
                <DishTile
                  key={dish.id}
                  dish={dish}
                  result={result}
                  onOrder={() => onOrder(dish)}
                  onAdjust={
                    onAdjust && !isDrink(dish) && adjustable(dish).length > 0
                      ? () => onAdjust(dish)
                      : undefined
                  }
                />
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

const tiles = 'grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(184px,1fr))]';

/** A dish to tap. The whole tile orders it; changing it is a button of its own on top. */
function DishTile({
  dish,
  result,
  onOrder,
  onAdjust,
}: {
  dish: MenuDish;
  result: Assessment | null;
  onOrder: () => void;
  onAdjust?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`press relative flex min-h-[104px] flex-col items-start gap-1.5 rounded-[12px] px-4 py-3.5 hover:bg-hover ${
        result?.outcome === 'DO_NOT_SERVE'
          ? 'bg-[light-dark(#fdf6f4,#2c2523)] shadow-[inset_0_0_0_1px_var(--pg-line)]'
          : 'bg-card shadow-[inset_0_0_0_1px_var(--pg-line)]'
      }`}
    >
      <button
        type="button"
        onClick={onOrder}
        aria-label={t('tables:orderDish', { dish: dish.name })}
        className="max-w-full text-left leading-tight font-semibold break-words hyphens-auto after:absolute after:inset-0 after:rounded-[12px]"
      >
        {dish.name}
      </button>
      {result && <AssessmentDetails result={result} dish={dish} />}
      <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-1.5 pt-1">
        <span className="text-soft tabular-nums">
          {dish.priceCents !== null && euro(dish.priceCents)}
        </span>
        {result && <OutcomeBadge outcome={result.outcome} />}
      </span>
      {onAdjust && (
        <button
          type="button"
          onClick={onAdjust}
          aria-label={t('tables:adjust.open', { dish: dish.name })}
          className="relative z-10 -mx-1 min-h-11 px-1 text-sm font-semibold text-brand-ink underline underline-offset-2"
        >
          {t('tables:adjust.button')}
        </button>
      )}
    </div>
  );
}

function DishGrid({
  dishes,
  judged,
  verdictOf,
  groupOf,
  arranged,
  onOrder,
  added,
}: Inner & { added: string | null }) {
  const { t } = useTranslation();
  const [path, setPath] = useState<[string?, string?]>([]);
  // With more than one group (Food, Drinks, or the owner's own), the grid opens on the groups.
  const [sectionName, setSection] = useState<string | null>(null);
  const top = arranged.length > 1;
  const section = top ? arranged.find((g) => g.name === sectionName) : arranged[0];
  const all = groups(dishes, groupOf, section ? [section] : []);
  const [group, sub] = path;
  const inGroup = all.find(([g]) => g === group)?.[1] ?? [];
  const subs = [...new Set(inGroup.flatMap((d) => (d.subcategory ? [d.subcategory] : [])))];
  const tile =
    'press grid min-h-[104px] content-between gap-1.5 rounded-[12px] px-4 py-3.5 text-left';

  const crumbs = (
    <nav aria-label={t('tables:pick.path')} className="mb-2 flex flex-wrap items-center gap-1">
      {(group || (top && section)) && (
        <button
          type="button"
          onClick={() => (group ? setPath(sub ? [group] : []) : setSection(null))}
          className="inline-flex min-h-11 items-center gap-0.5 pr-2 text-sm font-semibold text-brand-ink"
        >
          <ChevronLeft width={18} height={18} />
          {sub ? group : group && top && section ? section.name : t('tables:pick.categories')}
        </button>
      )}
      <span className="text-sm font-semibold">
        {sub ?? group ?? (top && section?.name) ?? t('tables:pick.categories')}
      </span>
    </nav>
  );

  const dishTile = (d: MenuDish) => (
    <DishTile
      key={d.id}
      dish={d}
      result={judged ? verdictOf(d.id) : null}
      onOrder={() => onOrder(d)}
    />
  );
  const folder = (
    name: string,
    list: MenuDish[],
    onClick: () => void,
    color = section?.color ?? 'brand',
  ) => (
    <button key={name} type="button" onClick={onClick} style={tileStyle(color)} className={tile}>
      <b className="text-base leading-snug font-semibold text-brand-ink">{name}</b>
      <span className="text-sm text-soft">
        {t(list.every(isDrink) ? 'tables:pick.drinkCount' : 'tables:pick.dishCount', {
          count: list.length,
        })}
      </span>
    </button>
  );

  let body;
  if (!section) {
    body = arranged.map((g) =>
      folder(
        g.name,
        groups(dishes, groupOf, [g]).flatMap(([, list]) => list),
        () => setSection(g.name),
        g.color,
      ),
    );
  } else if (!group) {
    body = all.map(([g, list]) => folder(g, list, () => setPath([g])));
  } else if (!sub && subs.length > 0) {
    body = [
      ...subs.map((s) =>
        folder(
          s,
          inGroup.filter((d) => d.subcategory === s),
          () => setPath([group, s]),
        ),
      ),
      ...inGroup.filter((d) => !d.subcategory).map(dishTile),
    ];
  } else {
    body = inGroup.filter((d) => !sub || d.subcategory === sub).map(dishTile);
  }

  return (
    <section>
      {crumbs}
      <div className={tiles}>{body}</div>
      {added && group && (
        <p aria-hidden="true" className="mt-2 text-sm font-medium text-soft">
          {t('tables:pick.added', { dish: added })}
        </p>
      )}
    </section>
  );
}
