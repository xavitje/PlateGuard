import {
  localName,
  type ComponentResponse,
  type DishResponse,
  type IngredientResponse,
} from '@plateguard/contracts';
import { MIX_ALLERGENS, missingAllergens } from '@plateguard/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin, useAdminSave, useAllergens, useCan } from './hooks';
import { IngredientForm } from './RecipesPage';
import { allergenLabel, button, input, mix, MixQuestion, primary, SaveError, vague } from './ui';

/** Herbs answered by every mix allergen already listed need no question. */
const mixOpen = (i: IngredientResponse) =>
  mix(i) && !MIX_ALLERGENS.every((c) => i.contains.includes(c));

/** Why "Klopt" cannot confirm this ingredient yet, or null when it can. */
function blocked(i: IngredientResponse, answer: string[] | undefined) {
  if (vague(i) && !i.verifiedAt) return 'vague';
  if (missingAllergens(i).contains.length) return 'library';
  return mixOpen(i) && !answer ? 'mix' : null;
}

/** The ingredient as it is, now confirmed: the same body the ingredient form saves. */
const confirmed = (i: IngredientResponse, add: string[] = []) => ({
  name: i.name,
  nameNl: i.nameNl,
  synonyms: i.synonyms,
  contains: [...new Set([...i.contains, ...add])],
  mayContain: i.mayContain,
  absentConfirmed: i.absentConfirmed,
  supplier: i.supplier,
  brand: i.brand,
  articleNumber: i.articleNumber,
  verified: true,
});

/** The dish's components in plate order, with the parts inside them. */
function partsOf(dish: DishResponse, byId: Map<string, ComponentResponse>) {
  const out: ComponentResponse[] = [];
  const walk = (id: string) => {
    const c = byId.get(id);
    if (!c || out.includes(c)) return;
    out.push(c);
    c.childIds.forEach(walk);
  };
  dish.componentIds.forEach(walk);
  return out;
}

/**
 * Receptuur > Nalopen: the dishes with unchecked ingredients, one per screen. "Klopt, volgende"
 * confirms every ingredient of the dish at once; an unclear one or one the library expects an
 * allergen in has to be fixed first. What is not confirmed stays "unknown" for guests.
 */
export function MenuReview() {
  const { t, i18n } = useTranslation();
  const can = useCan();
  const allergens = useAllergens().data ?? [];
  const dishes = useAdmin('dishes').data;
  const components = useAdmin('components').data;
  const ingredients = useAdmin('ingredients').data;
  const draft = useAdmin('menuDraft').data;
  // The dishes to check, fixed when the page opens so "12 of 43" holds while you confirm them.
  const [queue, setQueue] = useState<string[] | null>(null);
  const [at, setAt] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  // The herb question per ingredient: the allergens ticked, [] for "none of these".
  const [answers, setAnswers] = useState<Record<string, string[] | undefined>>({});
  const confirm = useAdminSave(async (c, l, list: IngredientResponse[]) => {
    for (const i of list) await c.saveIngredient(l, i.id, confirmed(i, answers[i.id]));
  });
  const replace = useAdminSave((c, l, comp: ComponentResponse, from: string, to: string) => {
    const { id, ...body } = comp;
    const ingredientIds = [...new Set(comp.ingredientIds.map((x) => (x === from ? to : x)))];
    return c.saveComponent(l, id, { ...body, ingredientIds });
  });

  if (!dishes || !components || !ingredients || !draft) return null;
  const compById = new Map(components.map((c) => [c.id, c]));
  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  const ingredientsOf = (d: DishResponse) =>
    partsOf(d, compById).flatMap((c) =>
      c.ingredientIds.map((id) => ingById.get(id)).filter((i) => !!i),
    );

  if (!queue) {
    // Menu order first, then the dishes not on the menu.
    const order = [...draft.dishIds, ...dishes.map((d) => d.id)];
    const ids = [...new Set(order)].filter((id) => {
      const d = dishes.find((x) => x.id === id);
      return d && ingredientsOf(d).some((i) => !i.verifiedAt);
    });
    setQueue(ids);
    return null;
  }

  if (!can('ingredient.verify'))
    return <p className="text-soft">{t('admin:ingredients.verifyNotAllowed')}</p>;
  const dish = dishes.find((d) => d.id === queue[at]);
  if (!dish)
    return (
      <p className="rounded-[10px] bg-green/10 p-3 text-sm">
        {queue.length ? t('admin:review.done') : t('admin:review.nothing')}
      </p>
    );

  const open = ingredientsOf(dish).filter((i) => !i.verifiedAt);
  const stuck = open.filter((i) => blocked(i, answers[i.id]));
  const next = () => {
    setEditing(null);
    setAt(at + 1);
  };
  const others = [...ingredients].sort((a, b) =>
    localName(a, i18n.language).localeCompare(localName(b, i18n.language), i18n.language),
  );

  return (
    <div className="grid max-w-3xl gap-4">
      <p className="text-soft">{t('admin:review.intro')}</p>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[22px] font-semibold">{localName(dish, i18n.language)}</h2>
        <span className="text-sm text-soft">
          {t('admin:review.progress', { at: at + 1, total: queue.length })}
        </span>
      </div>
      {dish.category && <p className="-mt-3 text-sm text-soft">{dish.category}</p>}
      <ul className="grid gap-3">
        {partsOf(dish, compById).map((c) => (
          <li key={c.id} className="rounded-[10px] border border-line p-3">
            <p className="font-medium">{localName(c, i18n.language)}</p>
            <ul className="mt-2 grid gap-2">
              {c.ingredientIds.map((id) => {
                const i = ingById.get(id);
                if (!i) return null;
                const why = !i.verifiedAt && blocked(i, answers[i.id]);
                return (
                  <li key={id} className="grid gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className={
                          i.verifiedAt
                            ? 'text-green'
                            : why
                              ? 'text-red'
                              : 'text-[var(--pg-out-warn)]'
                        }
                        aria-hidden
                      >
                        {i.verifiedAt ? '✓' : '●'}
                      </span>
                      <span className="font-medium">{localName(i, i18n.language)}</span>
                      {i.contains.map((a) => (
                        <span key={a} className="rounded-[6px] bg-red/10 px-2 text-sm">
                          {allergenLabel(allergens, a)}
                        </span>
                      ))}
                      {i.mayContain.map((a) => (
                        <span key={a} className="rounded-[6px] bg-amber/10 px-2 text-sm">
                          {t('admin:import.may')} {allergenLabel(allergens, a)}
                        </span>
                      ))}
                      {i.contains.length + i.mayContain.length === 0 && (
                        <span className="rounded-[6px] bg-line px-2 text-sm text-soft">
                          {t('admin:ingredients.noAllergens')}
                        </span>
                      )}
                      {i.verifiedAt && (
                        <span className="text-sm text-soft">{t('admin:review.checked')}</span>
                      )}
                      {!i.verifiedAt && (
                        <span className="ml-auto flex min-w-0 gap-2">
                          <button
                            className={`${button} shrink-0`}
                            onClick={() => setEditing(editing === id ? null : id)}
                          >
                            {t('admin:review.edit')}
                          </button>
                          <select
                            className={`${input} w-40 sm:w-48`}
                            aria-label={t('admin:review.replace', {
                              name: localName(i, i18n.language),
                            })}
                            value=""
                            onChange={(e) =>
                              e.target.value && replace.mutate([c, id, e.target.value])
                            }
                          >
                            <option value="">{t('admin:review.replacePick')}</option>
                            {others
                              .filter((o) => o.id !== id)
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {localName(o, i18n.language)}
                                  {o.verifiedAt ? ' ✓' : ''}
                                </option>
                              ))}
                          </select>
                        </span>
                      )}
                    </div>
                    {!i.verifiedAt && mixOpen(i) && (
                      <MixQuestion
                        allergens={allergens}
                        fixed={i.contains}
                        chosen={answers[id]}
                        onChange={(codes) => setAnswers({ ...answers, [id]: codes })}
                      />
                    )}
                    {why && why !== 'mix' && (
                      <p className="text-sm text-red">
                        {why === 'vague'
                          ? t('admin:ingredients.vagueHint', { name: localName(i, i18n.language) })
                          : t('admin:review.library')}
                      </p>
                    )}
                    {editing === id && (
                      <div className="rounded-[10px] border border-line-strong p-3">
                        <IngredientForm
                          key={id}
                          row={i}
                          onSaved={() => setEditing(null)}
                          onDeleted={() => setEditing(null)}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      <p className="text-sm text-soft">{t('admin:review.shared')}</p>
      {stuck.length > 0 && (
        <p className="text-sm text-red">{t('admin:review.stuck', { count: stuck.length })}</p>
      )}
      <SaveError error={confirm.error ?? replace.error} />
      <div className="flex flex-wrap gap-3">
        <button
          className={primary}
          disabled={stuck.length > 0 || confirm.isPending}
          onClick={() => confirm.mutate([open], { onSuccess: next })}
        >
          {open.length ? t('admin:review.confirm', { count: open.length }) : t('admin:review.next')}
        </button>
        <button className={button} onClick={next}>
          {t('admin:review.skip')}
        </button>
        <button className={button} disabled={at === 0} onClick={() => setAt(at - 1)}>
          {t('admin:review.back')}
        </button>
      </div>
    </div>
  );
}
