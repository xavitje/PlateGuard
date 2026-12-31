import {
  assess,
  normalizeLabel,
  searchIngredients,
  type GuestAllergy,
  type Severity,
} from '@plateguard/domain';
import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { allergyInfo } from '../allergy-info';
import { AllergyGuide, AllergyInfoDialog, useLongPress } from '../components/AllergyInfo';
import { AssessmentDetails } from '../components/AssessmentDetails';
import { DishPicker } from '../components/DishPicker';
import { Plus } from '../components/icons';
import { Plate } from '../components/Plate';
import { segmentItem } from '../components/segment';
import { button, fillScreen, input, panel, primary, primarySoft } from '../admin/ui';
import type { BillResponse, SeatResponse } from '@plateguard/contracts';
import { BillSummary } from '../components/BillSummary';
import { PayPanel } from '../components/PayPanel';
import { Receipt } from '../components/Receipt';
import { useCan } from '../admin/hooks';
import { IncidentReport, PlateIncident } from '../components/IncidentReport';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { SeveritySegment } from '../components/SeveritySegment';
import {
  allergyChoices,
  guestAllergenName,
  guestAllergyName,
  quickChoices,
  shortName,
  type AllergyChoice,
  type OptionGroup,
} from '../allergens';
import { useMenu, usePay, useTable, useTableWrite } from '../service/ServiceProvider';

const keyOf = (a: GuestAllergy) =>
  a.custom !== undefined
    ? `custom:${normalizeLabel(a.custom)}`
    : a.ingredient !== undefined
      ? `ingredient:${a.ingredient.id}`
      : a.allergen;

/** A quick pick: a tap adds it, holding it down explains it. */
function QuickButton({
  label,
  onAdd,
  onInfo,
}: {
  label: string;
  onAdd: () => void;
  onInfo?: () => void;
}) {
  const press = useLongPress(() => onInfo?.());
  const { consumeLong, ...handlers } = press;
  return (
    <button
      type="button"
      {...(onInfo ? handlers : {})}
      onClick={() => {
        if (!consumeLong()) onAdd();
      }}
      className={`${segmentItem(false)} [-webkit-touch-callout:none]`}
    >
      + {label}
    </button>
  );
}

/**
 * One table: seats, the allergies per seat (each with its own severity), and the menu judged live
 * by the same engine the server uses. Under "Other allergy" the waiter types and picks one of the
 * restaurant's ingredients (checked against the recipes), or keeps their own text (checked by hand).
 *
 * The menu shows each dish's outcome as guidance while taking the order. Only what is ordered
 * for a seat raises an alert, so the Alerts tab stays quiet until it matters.
 */
export function TableDetailPage() {
  const { label = '' } = useParams();
  const { t, i18n } = useTranslation();
  const tableQuery = useTable(label);
  const menu = useMenu();
  const write = useTableWrite(label);
  const can = useCan();
  const pay = usePay(label);
  // The receipt of the bill just paid: the table itself is free again by then.
  const [receipt, setReceipt] = useState<BillResponse | null>(null);
  const table = tableQuery.data;
  const seats = table?.seats ?? 4;
  const [params, setParams] = useSearchParams();
  const paying = params.has('pay');
  const [seatChoice, setSeat] = useState(() => {
    const s = Number(params.get('seat'));
    return Number.isInteger(s) && s >= 1 ? s : 1;
  });
  const seat = Math.min(seatChoice, seats);
  const seatOf = (n: number) => table?.bySeat.find((s) => s.seat === n);
  const seatState = seatOf(seat) ?? { allergies: [], noAllergy: false, orders: [] };
  const current = seatState.allergies;
  const dishes = menu.data?.dishes ?? [];
  const drinks = menu.data?.drinks ?? [];
  const ingredients = menu.data?.ingredients;
  const [customText, setCustomText] = useState('');
  // Open by itself until the guest at this seat has answered; the button decides after that.
  const [choosing, setChoosing] = useState<boolean | null>(null);
  const answered = current.length > 0 || seatState.noAllergy;
  const pickAllergies = choosing ?? !answered;
  const allergyText = (s: Pick<SeatResponse, 'allergies' | 'noAllergy'>) =>
    s.allergies.length > 0
      ? s.allergies
          .map(
            (a) =>
              `${guestAllergyName(a, lang)} (${t(`common:severity.${a.severity ?? 'SEVERE'}`).toLowerCase()})`,
          )
          .join(', ')
      : t(s.noAllergy ? 'tables:noAllergy' : 'tables:notAsked');
  const lang = i18n.language === 'nl' ? 'nl' : 'en';

  const nameOf = (a: GuestAllergy) => guestAllergyName(a, lang);

  const update = (next: GuestAllergy[]) =>
    write.mutate({ kind: 'seat', seat, body: { allergies: next, noAllergy: false } });
  const add = (a: GuestAllergy) => {
    if (current.some((c) => keyOf(c) === keyOf(a))) return;
    setChoosing(true);
    update([...current, a]);
  };
  const setSeverity = (key: string, severity: Severity) =>
    update(current.map((c) => (keyOf(c) === key ? { ...c, severity } : c)));
  const remove = (key: string) => update(current.filter((c) => keyOf(c) !== key));

  const allergyOptions = menu.data?.allergyOptions;
  const chosen = (c: AllergyChoice) => current.some((a) => keyOf(a) === keyOf(c.allergy));
  const quick = quickChoices(allergyOptions, lang).filter((c) => !chosen(c));
  const allChoices = allergyChoices(allergyOptions, lang);
  const choices = allChoices.filter((c) => !chosen(c));
  // The explanation for a choice, or for an allergy already on the seat (also the old GLUTEN/MILK).
  const infoKeyOf = (a: GuestAllergy) =>
    allChoices.find((c) => keyOf(c.allergy) === keyOf(a))?.key ?? a.allergen;
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const shownInfo = infoKey ? allergyInfo(infoKey, lang) : undefined;
  const infoChoice = allChoices.find((c) => c.key === infoKey);
  const guideItems = allChoices.flatMap((c) => {
    const info = allergyInfo(c.key, lang);
    return info ? [{ key: c.key, name: c.name, info }] : [];
  });
  const pickChoice = (key: string) => {
    const c = choices.find((o) => o.key === key);
    if (c) add(c.allergy);
  };

  const typed = customText.trim();
  const suggestions = useMemo(
    () => searchIngredients(customText, ingredients ?? [], 6),
    [customText, ingredients],
  );
  // An exact match is the same thing as the typed text, so Enter picks the ingredient.
  const exact = suggestions.find((m) => m.score === 3);

  const pickIngredient = (id: string, name: string) => {
    add({ ingredient: { id, name }, severity: 'SEVERE' });
    setCustomText('');
  };
  const addTyped = () => {
    if (!typed) return;
    add({ custom: typed, severity: 'SEVERE' });
    setCustomText('');
  };
  const submitOther = (e: FormEvent) => {
    e.preventDefault();
    if (exact) pickIngredient(exact.id, exact.name);
    else addTyped();
  };

  const verdicts = dishes.map((dish) => ({ dish, result: assess({ dish, guest: current }) }));
  const ordered = seatState.orders.flatMap((line) => {
    const dish = dishes.find((d) => d.id === line.dishId);
    return dish
      ? [{ line, dish, result: assess({ dish, guest: current, choices: line.choices }) }]
      : [];
  });
  const allPlates = (table?.bySeat ?? []).flatMap((s) =>
    s.orders.map((o) => ({
      id: o.id,
      seat: s.seat,
      name: dishes.find((d) => d.id === o.dishId)?.name ?? '',
    })),
  );

  const guests = (table?.bySeat ?? []).filter(
    (s) => s.allergies.length > 0 || s.noAllergy || s.orders.length > 0,
  ).length;
  const bill = table?.bill;
  const canPay = !!bill && bill.totalCents > bill.paidCents && can('bill.pay');

  return (
    <div className={fillScreen}>
      <header className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        {paying && canPay ? (
          <>
            <button type="button" className={button} onClick={() => setParams({})}>
              {t('tables:pay.back', { label })}
            </button>
            <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">
              {t('tables:pay.title')}
            </h1>
          </>
        ) : (
          <>
            <Link to="/tables" className={button}>
              {t('tables:title')}
            </Link>
            <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">
              {t('tables:table', { label })}
            </h1>
            {guests > 0 && <p className="text-soft">{t('tables:guests', { count: guests })}</p>}
          </>
        )}
      </header>
      {(tableQuery.isError || menu.isError) && (
        <p role="alert" className="mb-3 text-red">
          {t('common:loadError')}
        </p>
      )}
      {write.isError && (
        <p role="alert" className="mb-3 text-red">
          {t('common:saveError')}
        </p>
      )}
      {receipt && (
        <Receipt
          place={t('tables:table', { label })}
          bill={receipt}
          onClose={() => setReceipt(null)}
        />
      )}
      {!receipt && (!table || !menu.data) && !tableQuery.isError && !menu.isError && (
        <p className="text-soft">{t('common:loading')}</p>
      )}
      {!receipt && bill && paying && canPay && (
        <div className="grid gap-7 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:grid-rows-[minmax(0,1fr)]">
          <BillSummary bill={bill} paper />
          <PayPanel
            bill={bill}
            onPay={(body) => pay.mutateAsync(body).then((r) => r.bill)}
            onPaid={(paid) => {
              setReceipt(paid);
              setParams({}, { replace: true });
            }}
          />
        </div>
      )}
      {!receipt && table && menu.data && !(paying && canPay) && (
        <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[230px_minmax(0,1fr)_300px] lg:grid-rows-[minmax(0,1fr)] xl:grid-cols-[264px_minmax(0,1fr)_340px]">
          <div
            role="tablist"
            aria-orientation="vertical"
            className="grid grid-cols-4 gap-1.5 p-0.5 lg:auto-rows-[minmax(84px,1fr)] lg:grid-cols-1 lg:gap-2 lg:overflow-y-auto"
          >
            {Array.from({ length: seats }, (_, i) => i + 1).map((s) => {
              const state = seatOf(s);
              return (
                <button
                  key={s}
                  role="tab"
                  aria-selected={seat === s}
                  onClick={() => {
                    setSeat(s);
                    setChoosing(null);
                  }}
                  className={`press flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-[12px] px-1 py-2.5 text-center text-sm lg:max-h-[180px] lg:flex-row lg:justify-start lg:gap-3.5 lg:px-3.5 lg:text-left lg:text-base ${
                    seat === s
                      ? 'bg-brand-soft shadow-[inset_0_0_0_1.5px_var(--pg-brand-ink)]'
                      : 'bg-card shadow-[inset_0_0_0_1px_var(--pg-line)] hover:bg-hover'
                  }`}
                >
                  <Plate n={s} allergy={!!state && state.allergies.length > 0} />
                  <span className="min-w-0">
                    <span className="font-semibold">{t('tables:seat.label', { seat: s })}</span>
                    <span className="hidden text-sm text-soft lg:line-clamp-2">
                      {allergyText(state ?? { allergies: [], noAllergy: false })}
                    </span>
                    {state && state.orders.length > 0 && (
                      <span className="mt-1 hidden text-sm lg:line-clamp-2">
                        {state.orders
                          .map((o) => dishes.find((d) => d.id === o.dishId)?.name)
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid min-w-0 content-start gap-4 lg:overflow-y-auto lg:p-0.5">
            <section data-tour="allergies" className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-48">
                  <h2 className="text-[22px] font-bold">
                    {pickAllergies
                      ? t('tables:allergyFor', { seat })
                      : t('tables:seat.label', { seat })}
                  </h2>
                  <p className={current.length > 0 ? '' : 'text-soft'}>
                    {pickAllergies && current.length === 0
                      ? t('tables:askAllergies')
                      : allergyText(seatState)}
                  </p>
                </div>
                {answered && (
                  <button
                    type="button"
                    className={pickAllergies ? primarySoft : button}
                    aria-expanded={pickAllergies}
                    onClick={() => setChoosing(!pickAllergies)}
                  >
                    {pickAllergies
                      ? t('tables:allergyDone')
                      : t(current.length > 0 ? 'tables:allergyChange' : 'tables:allergyAdd')}
                  </button>
                )}
              </div>
              {pickAllergies && (
                <div className="border-t border-line px-5 pt-1">
                  {current.map((a) => {
                    const key = keyOf(a);
                    return (
                      <div key={key} className="grid gap-2 border-b border-line py-3">
                        <div className="flex items-center justify-between gap-2">
                          <b className="font-semibold">{nameOf(a)}</b>
                          {(() => {
                            const k = infoKeyOf(a);
                            return k && allergyInfo(k, lang) ? (
                              <button
                                type="button"
                                onClick={() => setInfoKey(k)}
                                aria-label={t('tables:info.open', { name: nameOf(a) })}
                                className="relative mr-auto grid size-7 place-items-center rounded-full border border-line-strong text-sm font-semibold text-soft after:absolute after:-inset-2 after:content-['']"
                              >
                                i
                              </button>
                            ) : null;
                          })()}
                          <button
                            type="button"
                            onClick={() => remove(key)}
                            aria-label={`${nameOf(a)} ×`}
                            className="-my-2 -mr-2.5 grid size-11 place-items-center rounded-full text-[22px] text-soft hover:bg-hover"
                          >
                            ×
                          </button>
                        </div>
                        <SeveritySegment
                          value={a.severity ?? 'SEVERE'}
                          onChange={(s) => setSeverity(key, s)}
                          label={nameOf(a)}
                        />
                        {a.custom !== undefined && (
                          <span className="text-sm text-soft">{t('tables:customHint')}</span>
                        )}
                        {a.ingredient !== undefined && (
                          <span className="text-sm text-soft">
                            {a.severity === 'SEVERE'
                              ? t('tables:ingredientHintSevere')
                              : t('tables:ingredientHint')}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  <div data-tour="quick-allergies" className="flex flex-wrap gap-2 py-3">
                    {current.length === 0 && (
                      <button
                        type="button"
                        aria-pressed={seatState.noAllergy}
                        onClick={() => {
                          write.mutate({
                            kind: 'seat',
                            seat,
                            body: { allergies: current, noAllergy: !seatState.noAllergy },
                          });
                          setChoosing(null);
                        }}
                        className={segmentItem(seatState.noAllergy)}
                      >
                        {t('tables:noAllergy')}
                      </button>
                    )}
                    {quick.map((c) => (
                      <QuickButton
                        key={c.key}
                        label={shortName(c.name)}
                        onAdd={() => add(c.allergy)}
                        onInfo={allergyInfo(c.key, lang) ? () => setInfoKey(c.key) : undefined}
                      />
                    ))}
                  </div>
                  <div className="-mt-2 flex flex-wrap items-center gap-x-2 pb-2 text-sm text-soft">
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="min-h-11 font-semibold text-brand-ink underline underline-offset-2"
                    >
                      {t('tables:info.guide')}
                    </button>
                    <span aria-hidden="true">{t('tables:info.longPress')}</span>
                  </div>
                  {shownInfo && (
                    <AllergyInfoDialog
                      name={infoChoice?.name ?? guestAllergenName(infoKey ?? '', lang)}
                      info={shownInfo}
                      onAdd={
                        infoChoice && !chosen(infoChoice)
                          ? () => {
                              add(infoChoice.allergy);
                              setInfoKey(null);
                            }
                          : undefined
                      }
                      onClose={() => setInfoKey(null)}
                    />
                  )}
                  {guideOpen && (
                    <AllergyGuide items={guideItems} onClose={() => setGuideOpen(false)} />
                  )}
                  <div className="grid items-end gap-3 pb-3 xl:grid-cols-2">
                    <div>
                      <label className="sr-only" htmlFor="more-allergies">
                        {t('tables:moreAllergies')}
                      </label>
                      {/* Picking adds it at once; the select always shows its prompt again. */}
                      <select
                        id="more-allergies"
                        value=""
                        onChange={(e) => pickChoice(e.target.value)}
                        className={input}
                      >
                        <option value="">{t('tables:moreAllergies')}</option>
                        {(['recipes', 'own', 'byHand'] as OptionGroup[]).map((group) => {
                          const inGroup = choices
                            .filter((c) => c.group === group)
                            .sort((a, b) => a.name.localeCompare(b.name, lang));
                          return inGroup.length === 0 ? null : (
                            <optgroup key={group} label={t(`tables:optionGroup.${group}`)}>
                              {inGroup.map((c) => (
                                <option key={c.key} value={c.key}>
                                  {c.name}
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                    </div>
                    <form onSubmit={submitOther} className="relative">
                      <label
                        className="mb-1.5 block text-sm font-semibold"
                        htmlFor="custom-allergy"
                      >
                        {t('tables:addCustom')}
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="custom-allergy"
                          value={customText}
                          onChange={(e) => setCustomText(e.target.value)}
                          placeholder={t('tables:customPlaceholder')}
                          maxLength={60}
                          autoComplete="off"
                          autoCorrect="off"
                          enterKeyHint="done"
                          role="combobox"
                          aria-expanded={typed.length > 0}
                          aria-controls="ingredient-suggestions"
                          className={input}
                        />
                      </div>
                      {typed && (
                        <ul
                          id="ingredient-suggestions"
                          aria-label={t('tables:suggestions')}
                          className="mt-2 grid gap-1 rounded-[10px] border border-line-strong bg-bg p-1"
                        >
                          {suggestions.map((m) => (
                            <li key={m.id}>
                              <button
                                type="button"
                                onClick={() => pickIngredient(m.id, m.name)}
                                className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] px-3 text-left text-sm hover:bg-mist active:bg-mist"
                              >
                                <span>
                                  <b className="font-semibold">{m.name}</b>
                                  {m.matched !== m.name && (
                                    <span className="text-soft"> · {m.matched}</span>
                                  )}
                                </span>
                                <span className="text-sm text-soft">{t('tables:inRecipes')}</span>
                              </button>
                            </li>
                          ))}
                          {!exact && (
                            <li>
                              <button
                                type="button"
                                onClick={addTyped}
                                className="press flex min-h-11 w-full items-center gap-1.5 rounded-[10px] px-3 text-left text-sm hover:bg-mist active:bg-mist"
                              >
                                <Plus width={16} height={16} />
                                {t('tables:useTyped', { text: typed })}
                              </button>
                            </li>
                          )}
                        </ul>
                      )}
                    </form>
                  </div>
                  <p className="pb-4 text-sm text-soft">{t('tables:addAllergenHint')}</p>
                </div>
              )}

              <div className="border-t border-line px-5 py-2">
                <h3 className="sr-only">{t('tables:orderedForSeat', { seat })}</h3>
                {ordered.length === 0 && (
                  <p className="py-1.5 text-soft">{t('tables:nothingOrdered')}</p>
                )}
                {ordered.map(({ line, dish, result }) => (
                  <div
                    key={line.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2.5 gap-y-0.5 border-b border-line py-3 last:border-b-0"
                  >
                    <b className="text-base font-semibold">{dish.name}</b>
                    {current.length > 0 ? <OutcomeBadge outcome={result.outcome} /> : <span />}
                    {line.status === 'ASSESSED' || line.status === 'REJECTED' ? (
                      <button
                        type="button"
                        onClick={() => write.mutate({ kind: 'cancel', plateId: line.id })}
                        aria-label={t('tables:cancelOrder', { dish: dish.name })}
                        className="-my-2 -mr-2.5 grid size-11 place-items-center rounded-full text-[22px] text-soft hover:bg-hover"
                      >
                        ×
                      </button>
                    ) : (
                      <span />
                    )}
                    {line.status === 'REJECTED' ? (
                      <p role="alert" className="col-span-3 text-sm font-semibold text-red">
                        {t('tables:rejected', { reason: line.rejectReason ?? '' })}
                      </p>
                    ) : (
                      line.status !== 'ASSESSED' && (
                        <p className="col-span-3 text-sm text-soft">
                          {t(`tables:status.${line.status}`)}
                        </p>
                      )
                    )}
                    {current.length > 0 && line.status !== 'SERVED' && (
                      <AssessmentDetails result={result} dish={dish} />
                    )}
                    {line.approved && (
                      <p className="col-span-3 text-sm font-semibold">
                        {t('tables:approvedByKitchen', { reason: line.approved })}
                      </p>
                    )}
                    {line.note && (
                      <p className="col-span-3 text-sm text-soft">
                        {t('tables:confirmStop.shown', { note: line.note })}
                      </p>
                    )}
                    {line.status === 'SERVED' && (
                      <PlateIncident
                        label={label}
                        seats={seats}
                        plate={{ id: line.id, seat, name: dish.name }}
                        plates={allPlates}
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            <div data-tour="menu">
              <DishPicker
                title={t('tables:menuForSeat', { seat })}
                dishes={dishes}
                cards={menu.data.cards}
                judged={current.length > 0}
                verdictOf={(id) => verdicts.find((v) => v.dish.id === id)!.result}
                guest={current}
                onOrder={(dish, note, choices) =>
                  write.mutate({ kind: 'order', seat, dishId: dish.id, note, choices })
                }
                drinks={drinks}
                onDrink={(dishId) => write.mutate({ kind: 'drink', seat, dishId })}
                layout={menu.data.layout}
              />
            </div>
            <p className="text-sm text-soft">{t('tables:menuGuidance')}</p>
            <IncidentReport label={label} seats={seats} seat={seat} plates={allPlates} />
          </div>
          {bill ? (
            <BillSummary
              bill={bill}
              removable={new Set(drinks.map((d) => d.id))}
              onRemove={(l) =>
                write.mutate({
                  kind: 'correct',
                  dishId: l.dishId!,
                  seat: l.seat,
                  reason: t('tables:bill.mistake'),
                })
              }
            >
              {canPay && (
                <button
                  type="button"
                  className={`${primary} min-h-16 w-full text-[19px]!`}
                  onClick={() => setParams({ pay: '1' })}
                >
                  {t('tables:pay.title')}
                </button>
              )}
            </BillSummary>
          ) : (
            <div className={`${panel} p-5 max-lg:hidden`}>
              <p className="text-[22px] font-bold">{t('tables:bill.title')}</p>
              <p className="text-soft">{t('tables:bill.empty')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
