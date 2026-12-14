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
import { ChevronLeft, Plus } from './icons';
import { OutcomeBadge } from './OutcomeBadge';
import { segmentItem, segmentTrack } from './segment';
import { tileStyle } from './tileColor';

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
      <div className="mx-1.5 mt-4 mb-2 flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-semibold tracking-normal text-soft">{title}</h2>
        <div
          role="group"
          aria-label={t('tables:pick.view')}
          className="flex rounded-full bg-mist p-0.5 text-[13px] font-semibold"
        >
          {(['list', 'grid'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => choose(m)}
              className={`min-h-8 rounded-full px-3 ${mode === m ? 'bg-raised text-ink shadow-sm' : 'text-soft'}`}
            >
              {t(`tables:pick.${m}`)}
            </button>
          ))}
        </div>
      </div>
      {cards.length > 1 && (
        <div
          role="tablist"
          aria-label={t('tables:pick.cards')}
          className={`${segmentTrack} mx-1.5 mb-2`}
        >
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
        <p role="alert" className="mx-1.5 mb-2 rounded-[12px] bg-red/10 p-3 text-[14px] text-red">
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
        className="grid w-full max-w-md gap-3 rounded-[22px] bg-card p-5 shadow-xl"
      >
        <OutcomeBadge outcome="DO_NOT_SERVE" />
        <h2 id="dns-title" className="text-[20px] leading-tight font-bold">
          {t('tables:confirmStop.title', { dish: dish.name })}
        </h2>
        <p id="dns-body" className="text-[14.5px] text-soft">
          {t('tables:confirmStop.body')}
        </p>
        {onAdjust && (
          <button
            type="button"
            onClick={onAdjust}
            className="press min-h-11 rounded-full bg-brand px-4 text-[15px] font-semibold text-white"
          >
            {t('tables:adjust.instead')}
          </button>
        )}
        <label className="grid gap-1.5 text-[14px] font-semibold">
          {t('tables:confirmStop.note')}
          <textarea
            ref={field}
            required
            maxLength={300}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('tables:confirmStop.placeholder')}
            className="rounded-xl border border-line-strong bg-bg px-3 py-2 text-base font-normal"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="press min-h-11 rounded-full bg-mist px-4 shadow-[inset_0_0_0_1px_var(--pg-line-strong)] text-[15px] font-semibold"
          >
            {t('tables:confirmStop.cancel')}
          </button>
          <button
            type="submit"
            disabled={!ok}
            className="press min-h-11 rounded-full bg-red px-4 text-[15px] font-semibold text-white disabled:opacity-40"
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
        className="grid max-h-[90dvh] w-full max-w-md gap-3 overflow-y-auto rounded-[22px] bg-card p-5 shadow-xl"
      >
        <h2 id="adjust-title" className="text-[20px] leading-tight font-bold">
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
              <legend className="mb-1.5 text-[14px] font-semibold">{c.name}</legend>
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
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2.5 gap-y-1 rounded-xl bg-bg p-3"
        >
          <span className="text-[14px] font-semibold">{t('tables:adjust.verdict')}</span>
          {guest.length > 0 ? <OutcomeBadge outcome={result.outcome} /> : <span />}
          <AssessmentDetails result={result} dish={dish} />
          {omitRefused && (
            <span className="col-span-full text-[12.5px] text-soft">
              {t('tables:adjust.omitNotEnough')}
            </span>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="press min-h-11 rounded-full bg-mist px-4 shadow-[inset_0_0_0_1px_var(--pg-line-strong)] text-[15px] font-semibold"
          >
            {t('tables:confirmStop.cancel')}
          </button>
          <button
            type="submit"
            className="press min-h-11 rounded-full bg-brand px-4 text-[15px] font-semibold text-white"
          >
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
  const chip = (active: boolean) =>
    `min-h-9 shrink-0 rounded-full px-3.5 text-[14px] font-medium whitespace-nowrap ${
      active ? 'bg-brand-soft font-semibold text-brand-ink' : 'bg-card text-ink'
    }`;

  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('tables:pick.search')}
        aria-label={t('tables:pick.search')}
        className="mb-2 min-h-11 w-full rounded-full border border-line bg-card px-4 text-base"
      />
      <div role="group" aria-label={t('tables:pick.filter')} className="scroll-x mb-2 flex gap-1.5">
        <button
          type="button"
          aria-pressed={group === null}
          onClick={() => setGroup(null)}
          className={chip(group === null)}
        >
          {t('tables:pick.all')}
        </button>
        {all.map(([g]) => (
          <button
            key={g}
            type="button"
            aria-pressed={group === g}
            onClick={() => setGroup(group === g ? null : g)}
            className={chip(group === g)}
          >
            {g}
          </button>
        ))}
        {judged && (
          <button
            type="button"
            aria-pressed={hideStop}
            onClick={() => setHideStop(!hideStop)}
            className={chip(hideStop)}
          >
            {t('tables:pick.hideStop')}
          </button>
        )}
      </div>
      <section className="rounded-[18px] bg-card px-3.5 py-1">
        {shown.length === 0 && <p className="py-3 text-sm text-soft">{t('tables:pick.none')}</p>}
        {shown.map(([g, list]) => (
          <div key={g}>
            <h3 className="pt-3 text-[13px] font-semibold tracking-normal text-soft">{g}</h3>
            {list.map((dish) => {
              const result = judged ? verdictOf(dish.id) : null;
              return (
                <div
                  key={dish.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5 border-b border-line py-3 last:border-b-0"
                >
                  <span className="grid min-w-0 justify-items-start gap-1">
                    <span className="break-words">
                      <b className="text-[15px] font-semibold">{dish.name}</b>
                      {dish.subcategory && (
                        <span className="ml-1.5 text-[12.5px] text-soft">{dish.subcategory}</span>
                      )}
                    </span>
                    {result && <OutcomeBadge outcome={result.outcome} />}
                  </span>
                  <span className="flex items-center gap-1.5">
                    {onAdjust && !isDrink(dish) && adjustable(dish).length > 0 && (
                      <button
                        type="button"
                        onClick={() => onAdjust(dish)}
                        aria-label={t('tables:adjust.open', { dish: dish.name })}
                        className="press inline-flex min-h-9 items-center rounded-full bg-mist px-3 shadow-[inset_0_0_0_1px_var(--pg-line-strong)] text-[13px] font-semibold"
                      >
                        {t('tables:adjust.button')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOrder(dish)}
                      aria-label={t('tables:orderDish', { dish: dish.name })}
                      className="press inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-soft px-3 text-[13px] font-semibold text-brand-ink"
                    >
                      <Plus width={14} height={14} />
                      {t('tables:order')}
                    </button>
                  </span>
                  {result && <AssessmentDetails result={result} dish={dish} />}
                </div>
              );
            })}
          </div>
        ))}
      </section>
    </>
  );
}

const TONE: Partial<Record<Assessment['outcome'], string>> = {
  DO_NOT_SERVE: 'border-[var(--pg-out-stop)]',
  UNKNOWN: 'border-[var(--pg-out-unknown)]',
  CAUTION: 'border-[var(--pg-out-warn)]',
  ADAPTABLE: 'border-[var(--pg-out-adjust)]',
};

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
    'press grid min-h-[88px] content-between gap-1.5 rounded-2xl border-2 p-3 text-left shadow-sm';

  const crumbs = (
    <nav aria-label={t('tables:pick.path')} className="mb-2 flex flex-wrap items-center gap-1">
      {(group || (top && section)) && (
        <button
          type="button"
          onClick={() => (group ? setPath(sub ? [group] : []) : setSection(null))}
          className="inline-flex min-h-9 items-center gap-0.5 pr-2 text-[14px] font-semibold text-brand-ink"
        >
          <ChevronLeft width={18} height={18} />
          {sub ? group : group && top && section ? section.name : t('tables:pick.categories')}
        </button>
      )}
      <span className="text-[14px] font-semibold">
        {sub ?? group ?? (top && section?.name) ?? t('tables:pick.categories')}
      </span>
    </nav>
  );

  const dishTile = (d: MenuDish) => {
    const result = judged ? verdictOf(d.id) : null;
    return (
      <button
        key={d.id}
        type="button"
        onClick={() => onOrder(d)}
        aria-label={t('tables:orderDish', { dish: d.name })}
        className={`${tile} bg-card ${result ? (TONE[result.outcome] ?? 'border-transparent') : 'border-transparent'}`}
      >
        <b className="text-[15px] leading-snug font-semibold">{d.name}</b>
        {result && <OutcomeBadge outcome={result.outcome} />}
      </button>
    );
  };
  const folder = (
    name: string,
    list: MenuDish[],
    onClick: () => void,
    color = section?.color ?? 'brand',
  ) => (
    <button
      key={name}
      type="button"
      onClick={onClick}
      style={tileStyle(color)}
      className={`${tile} border-transparent`}
    >
      <b className="text-[16px] leading-snug font-semibold text-brand-ink">{name}</b>
      <span className="text-[12.5px] text-soft">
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
    <section className="rounded-[18px] bg-card/60 p-0.5">
      {crumbs}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{body}</div>
      {added && group && (
        <p aria-hidden="true" className="mt-2 text-[13px] font-medium text-soft">
          {t('tables:pick.added', { dish: added })}
        </p>
      )}
    </section>
  );
}
