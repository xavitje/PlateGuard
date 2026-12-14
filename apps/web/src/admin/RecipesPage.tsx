import type {
  ComponentDraft,
  ComponentResponse,
  DishDraft,
  DishResponse,
  IngredientAlternative,
  IngredientDraft,
  IngredientResponse,
} from '@plateguard/contracts';
import { localName } from '@plateguard/contracts';
import { MIX_ALLERGENS, missingAllergens } from '@plateguard/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin, useAdminSave, useAllergens, useCan } from './hooks';
import {
  allergenLabel,
  AllergenPicker,
  button,
  CheckList,
  Field,
  input,
  MasterDetail,
  NameSelect,
  PRICE_PATTERN,
  primary,
  SaveError,
  mix,
  MixQuestion,
  Toggle,
  vague,
} from './ui';
import { MenuImport } from './MenuImport';
import { MenuReview } from './MenuReview';
import { PageHeader } from '../shell/TabsLayout';
import { segmentItem, segmentTrack } from '../components/segment';

const TABS = ['ingredients', 'components', 'dishes', 'import', 'review'] as const;
type Tab = (typeof TABS)[number];

/** The recipe database: ingredients, the components made from them, and the dishes. */
export function RecipesPage() {
  const { t } = useTranslation();
  // ?tab=review: straight to reviewing after a menu import on the start page.
  const asked = new URLSearchParams(window.location.search).get('tab') as Tab;
  const [tab, setTab] = useState<Tab>(TABS.includes(asked) ? asked : 'ingredients');
  return (
    <>
      <PageHeader title={t('admin:nav.recipes')} description={t('admin:recipes.intro')} />
      <div role="tablist" className={`${segmentTrack} mb-5 sm:w-fit`}>
        {TABS.map((k) => (
          <button
            key={k}
            role="tab"
            data-tour={`recipes-${k}`}
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={segmentItem(tab === k)}
          >
            {t(`admin:recipes.tabs.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'ingredients' && <Ingredients />}
      {tab === 'components' && <Components />}
      {tab === 'dishes' && <Dishes />}
      {tab === 'import' && <MenuImport onReview={() => setTab('review')} />}
      {tab === 'review' && <MenuReview />}
    </>
  );
}

/** Rows named in the user's language and sorted that way, for lists and pickers. */
export function useLocalNames<T extends { name: string; nameNl: string | null }>(rows: T[]): T[] {
  const lang = useTranslation().i18n.language;
  return rows
    .map((r) => ({ ...r, name: localName(r, lang) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

/**
 * The Dutch and English name. One is enough: the other language shows it too. The English
 * slot (name) is the one that is always filled, so it gets the Dutch name when English is empty.
 */
export function useNames(row?: { name: string; nameNl: string | null }) {
  const [nl, setNl] = useState(row?.nameNl ?? '');
  const [en, setEn] = useState(row && row.name !== row.nameNl ? row.name : '');
  return {
    nl,
    en,
    setNl,
    setEn,
    body: { name: en.trim() || nl.trim(), nameNl: nl.trim() || null },
  };
}

export function NameFields({
  names,
  onBlur,
}: {
  names: ReturnType<typeof useNames>;
  onBlur?: () => void;
}) {
  const { t } = useTranslation();
  const none = !names.nl.trim() && !names.en.trim();
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <Field label={t('admin:fields.nameNl')}>
        <input
          className={input}
          required={none}
          value={names.nl}
          onChange={(e) => names.setNl(e.target.value)}
          onBlur={onBlur}
        />
      </Field>
      <Field label={t('admin:fields.nameEn')} hint={t('admin:fields.nameHint')}>
        <input
          className={input}
          required={none}
          value={names.en}
          onChange={(e) => names.setEn(e.target.value)}
          onBlur={onBlur}
        />
      </Field>
    </div>
  );
}

const csv = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

function Ingredients() {
  const { t } = useTranslation();
  const rows = useLocalNames(useAdmin('ingredients').data ?? []);
  const [selected, setSelected] = useState<string | null>(null);
  const current = rows.find((r) => r.id === selected);
  const raw = useAdmin('ingredients').data ?? [];
  const rawIngredient = (id: string) => raw.find((r) => r.id === id);
  return (
    <MasterDetail
      items={rows.map((r) => ({
        id: r.id,
        name: r.name,
        meta: (
          <>
            {missingAllergens(rawIngredient(r.id) ?? r).contains.length > 0 && (
              <span className="rounded-full bg-amber/15 px-2 text-[12px] font-semibold text-amber">
                {t('admin:ingredients.libraryBadge')}
              </span>
            )}
            {vague(rawIngredient(r.id) ?? r) && !r.verifiedAt && (
              <span className="rounded-full bg-red/15 px-2 text-[12px] font-semibold text-red">
                {t('admin:ingredients.vagueBadge')}
              </span>
            )}
            {!r.verifiedAt && (
              <span className="rounded-full bg-amber/15 px-2 text-[12px] font-semibold text-amber">
                {t('admin:ingredients.unverified')}
              </span>
            )}
          </>
        ),
      }))}
      selected={selected}
      onSelect={setSelected}
      onNew={() => setSelected('new')}
      newLabel={t('admin:ingredients.new')}
      detail={
        selected ? (
          <IngredientForm
            key={selected}
            row={current && rawIngredient(current.id)}
            onSaved={(r) => setSelected(r.id)}
            onDeleted={() => setSelected(null)}
            onOpen={setSelected}
          />
        ) : (
          <p className="text-soft">{t('admin:pick')}</p>
        )
      }
    />
  );
}

export function IngredientForm({
  row,
  onSaved,
  onDeleted,
  onOpen,
}: {
  row?: IngredientResponse;
  onSaved: (r: IngredientResponse) => void;
  onDeleted: () => void;
  /** Opens another ingredient, such as a new alternative that still needs its label check. */
  onOpen?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const can = useCan();
  const allergens = useAllergens().data ?? [];
  const names = useNames(row);
  const name = localName(names.body, i18n.language);
  const [synonyms, setSynonyms] = useState(row?.synonyms.join(', ') ?? '');
  const [contains, setContains] = useState(row?.contains ?? []);
  const [mayContain, setMayContain] = useState(row?.mayContain ?? []);
  const [supplier, setSupplier] = useState(row?.supplier ?? '');
  const [brand, setBrand] = useState(row?.brand ?? '');
  const [articleNumber, setArticleNumber] = useState(row?.articleNumber ?? '');
  const [verified, setVerified] = useState(!!row?.verifiedAt);
  const [absentConfirmed, setAbsentConfirmed] = useState(row?.absentConfirmed ?? []);
  const [alternatives, setAlternatives] = useState(row?.alternatives ?? []);
  const [autoFilled, setAutoFilled] = useState(false);
  // "Zuivel" has no label of its own: checking it is the owner's call, logged with their name.
  const isVague = vague(names.body);
  // "Kruiden" is checked once someone said which of celery, mustard, sesame or gluten it holds.
  const [mixAnswer, setMixAnswer] = useState<string[] | undefined>();
  const mixAsked =
    mix(names.body) && !row?.verifiedAt && !MIX_ALLERGENS.every((c) => contains.includes(c));
  const canVerify = !mixAsked || mixAnswer !== undefined;
  const nameOf = (code: string) => allergenLabel(allergens, code);
  const list = (codes: string[]) => codes.map(nameOf).join(', ');
  // What the library expects that is not listed, before and after the label confirmations.
  const expected = missingAllergens({ ...names.body, contains, mayContain });
  const unconfirmed = expected.contains.filter((c) => !absentConfirmed.includes(c));
  // A new ingredient gets the library's allergens as soon as its name is typed.
  const fill = () => {
    if (row || expected.contains.length + expected.mayContain.length === 0) return;
    setContains([...contains, ...expected.contains]);
    setMayContain([...mayContain, ...expected.mayContain]);
    setAutoFilled(true);
  };
  const save = useAdminSave((c, l, id: string | null, body: IngredientDraft) =>
    c.saveIngredient(l, id, body),
  );
  const changedAllergens =
    !!row &&
    (row.contains.join() !== contains.join() || row.mayContain.join() !== mayContain.join());
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          [
            row?.id ?? null,
            {
              ...names.body,
              synonyms: csv(synonyms),
              // Typed and saved with Enter, before the name field lost focus.
              contains: [
                ...new Set([
                  ...contains,
                  ...(row || autoFilled ? [] : expected.contains),
                  ...(mixAnswer ?? []),
                ]),
              ],
              mayContain:
                row || autoFilled
                  ? mayContain
                  : [...new Set([...mayContain, ...expected.mayContain])],
              absentConfirmed: verified && canVerify ? absentConfirmed : [],
              supplier: supplier || null,
              brand: brand || null,
              articleNumber: articleNumber || null,
              verified: verified && canVerify,
              alternatives,
            },
          ],
          { onSuccess: onSaved },
        );
      }}
    >
      <h2 className="text-xl font-semibold">
        {row ? localName(row, i18n.language) : t('admin:ingredients.new')}
      </h2>
      {row && row.usedIn > 0 && (
        <p className="text-[13.5px] text-soft">
          {t('admin:ingredients.usedIn', { count: row.usedIn })}
        </p>
      )}
      <NameFields names={names} onBlur={fill} />
      <Field label={t('admin:ingredients.synonyms')} hint={t('admin:ingredients.synonymsHint')}>
        <input className={input} value={synonyms} onChange={(e) => setSynonyms(e.target.value)} />
      </Field>
      <AllergenPicker
        label={t('admin:ingredients.contains')}
        allergens={allergens}
        value={contains}
        onChange={setContains}
      />
      <AllergenPicker
        label={t('admin:ingredients.mayContain')}
        allergens={allergens}
        value={mayContain}
        onChange={setMayContain}
      />
      {autoFilled && (
        <p className="text-[13.5px] text-soft">{t('admin:ingredients.libraryAutoFilled')}</p>
      )}
      {expected.contains.length > 0 && (
        <div
          role={unconfirmed.length > 0 ? 'alert' : 'status'}
          className={`grid gap-2 rounded-[12px] p-3 text-[13.5px] ${unconfirmed.length > 0 ? 'bg-amber/10' : 'bg-line/40'}`}
        >
          <p className={`font-semibold ${unconfirmed.length > 0 ? 'text-amber' : ''}`}>
            {t('admin:ingredients.libraryTitle', {
              name,
              allergens: list(expected.contains),
            })}
          </p>
          <p>
            {unconfirmed.length > 0
              ? t('admin:ingredients.libraryMissing')
              : t('admin:ingredients.libraryAllConfirmed')}
          </p>
          {unconfirmed.length > 0 && (
            <div>
              <button
                type="button"
                className={button}
                onClick={() => setContains([...contains, ...unconfirmed])}
              >
                {t('admin:ingredients.libraryAdd')}
              </button>
            </div>
          )}
          {expected.contains.map((code) => (
            <Toggle
              key={code}
              label={t('admin:ingredients.libraryConfirm', { allergen: nameOf(code) })}
              hint={
                can('ingredient.verify')
                  ? t('admin:ingredients.libraryConfirmHint')
                  : t('admin:ingredients.libraryConfirmNotAllowed')
              }
              checked={absentConfirmed.includes(code)}
              disabled={!can('ingredient.verify')}
              onChange={(on) => {
                setAbsentConfirmed(
                  on ? [...absentConfirmed, code] : absentConfirmed.filter((c) => c !== code),
                );
                // Confirming is a label check: it records a verification.
                if (on) setVerified(true);
              }}
            />
          ))}
          <div className="flex flex-wrap items-center gap-2 text-soft">
            <span>
              {t('admin:ingredients.librarySubstitute', { allergens: list(expected.contains) })}
            </span>
            <button
              type="button"
              className={button}
              onClick={() => document.getElementById(ALT_INPUT)?.focus()}
            >
              {t('admin:ingredients.alternativeAdd')}
            </button>
          </div>
        </div>
      )}
      {expected.mayContain.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-soft">
          <span>
            {t('admin:ingredients.libraryTraces', { allergens: list(expected.mayContain) })}
          </span>
          <button
            type="button"
            className={button}
            onClick={() => setMayContain([...mayContain, ...expected.mayContain])}
          >
            {t('admin:ingredients.libraryAddTraces')}
          </button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('admin:ingredients.supplier')}>
          <input className={input} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
        </Field>
        <Field label={t('admin:ingredients.brand')}>
          <input className={input} value={brand} onChange={(e) => setBrand(e.target.value)} />
        </Field>
        <Field label={t('admin:ingredients.articleNumber')}>
          <input
            className={input}
            value={articleNumber}
            onChange={(e) => setArticleNumber(e.target.value)}
          />
        </Field>
      </div>
      <Alternatives
        selfId={row?.id}
        name={name}
        value={alternatives}
        onChange={setAlternatives}
        onOpen={onOpen}
      />
      {mixAsked && can('ingredient.verify') && (
        <MixQuestion
          allergens={allergens}
          fixed={contains}
          chosen={mixAnswer}
          onChange={setMixAnswer}
        />
      )}
      <Toggle
        label={t('admin:ingredients.verified')}
        hint={
          can('ingredient.verify')
            ? t('admin:ingredients.verifiedHint')
            : t('admin:ingredients.verifyNotAllowed')
        }
        checked={verified && canVerify}
        disabled={!can('ingredient.verify') || !canVerify}
        onChange={(on) => {
          setVerified(on);
          if (!on) setAbsentConfirmed([]);
        }}
      />
      {isVague && (
        <p className={`text-[13.5px] ${verified ? 'text-soft' : 'text-amber'}`}>
          {t(verified ? 'admin:ingredients.vagueOverruled' : 'admin:ingredients.vagueHint', {
            name,
          })}
        </p>
      )}
      {changedAllergens && verified && row?.verifiedAt && (
        <p className="text-[13.5px] text-soft">{t('admin:ingredients.reverify')}</p>
      )}
      <SaveError error={save.error} />
      <div>
        <button className={primary} disabled={save.isPending}>
          {t('admin:save')}
        </button>
      </div>
      {row && <DeleteIngredient row={row} onDeleted={onDeleted} />}
    </form>
  );
}

const ALT_INPUT = 'ingredient-alternative';

/**
 * Alternatives in stock (gluten-free couscous for couscous). Pick an ingredient or type a new
 * name: a new one is made at once with the library's allergens, still unchecked. PlateGuard only
 * offers an alternative that passes the allergy check itself, so an unchecked one waits.
 */
function Alternatives({
  selfId,
  name,
  value,
  onChange,
  onOpen,
}: {
  selfId?: string;
  name: string;
  value: IngredientAlternative[];
  onChange: (v: IngredientAlternative[]) => void;
  onOpen?: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const all = useLocalNames(useAdmin('ingredients').data ?? []).filter((i) => i.id !== selfId);
  const [typed, setTyped] = useState('');
  const create = useAdminSave((c, l, body: IngredientDraft) => c.saveIngredient(l, null, body));
  const add = (id: string) => {
    if (!value.some((a) => a.replacementId === id))
      onChange([...value, { replacementId: id, suitableForSevere: false }]);
    setTyped('');
  };
  const submit = () => {
    const text = typed.trim();
    if (!text) return;
    const found = all.find((i) => i.name.toLowerCase() === text.toLowerCase());
    if (found) return add(found.id);
    const body = { name: text, nameNl: i18n.language === 'nl' ? text : null };
    const expected = missingAllergens({ ...body, contains: [], mayContain: [] });
    create.mutate([{ ...body, contains: expected.contains, mayContain: expected.mayContain }], {
      onSuccess: (r) => add(r.id),
    });
  };
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[13.5px] font-medium text-soft">
        {t('admin:ingredients.alternatives')} <span className="font-normal">({value.length})</span>
      </legend>
      <p className="-mt-1 text-[12.5px] text-soft">
        {t('admin:ingredients.alternativesHint', { name })}
      </p>
      {value.map((a) => {
        const alt = all.find((i) => i.id === a.replacementId);
        return (
          <div key={a.replacementId} className="grid gap-1 rounded-[12px] bg-line/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14.5px]">
                {name} <span className="font-semibold text-amber">→</span>{' '}
                <span className="font-semibold">{alt?.name ?? '…'}</span>
              </span>
              <button
                type="button"
                className={button}
                onClick={() => onChange(value.filter((x) => x.replacementId !== a.replacementId))}
              >
                {t('admin:ingredients.alternativeRemove')}
              </button>
            </div>
            {alt && !alt.verifiedAt && (
              <p className="flex flex-wrap items-center gap-2 text-[13px] text-amber">
                {t('admin:ingredients.alternativeUnverified')}
                {onOpen && (
                  <button type="button" className={button} onClick={() => onOpen(alt.id)}>
                    {t('admin:ingredients.alternativeOpen')}
                  </button>
                )}
              </p>
            )}
            <Toggle
              label={t('admin:ingredients.alternativeSevere')}
              hint={t('admin:ingredients.alternativeSevereHint')}
              checked={a.suitableForSevere}
              onChange={(on) =>
                onChange(
                  value.map((x) =>
                    x.replacementId === a.replacementId ? { ...x, suitableForSevere: on } : x,
                  ),
                )
              }
            />
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <input
          id={ALT_INPUT}
          className={`${input} min-w-0 flex-1`}
          list={`${ALT_INPUT}-list`}
          placeholder={t('admin:ingredients.alternativePlaceholder')}
          aria-label={t('admin:ingredients.alternativeAdd')}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the alternative; it must not save the whole form.
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
        />
        <datalist id={`${ALT_INPUT}-list`}>
          {all.map((i) => (
            <option key={i.id} value={i.name} />
          ))}
        </datalist>
        <button
          type="button"
          className={button}
          disabled={!typed.trim() || create.isPending}
          onClick={submit}
        >
          {t('admin:ingredients.alternativeAdd')}
        </button>
      </div>
      <SaveError error={create.error} />
    </fieldset>
  );
}

/**
 * Deleting is only for an ingredient no component uses, so no dish quietly loses an allergen.
 * One that is used names its components: take it out there first (or swap in the duplicate).
 */
function DeleteIngredient({ row, onDeleted }: { row: IngredientResponse; onDeleted: () => void }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const users = useLocalNames(useAdmin('components').data ?? []).filter((c) =>
    c.ingredientIds.includes(row.id),
  );
  const remove = useAdminSave((c, l, id: string) => c.deleteIngredient(l, id));
  if (users.length > 0)
    return (
      <p className="rounded-[12px] bg-line/40 p-3 text-[13.5px] text-soft">
        {t('admin:ingredients.deleteInUse', {
          count: users.length,
          components: users.map((c) => c.name).join(', '),
        })}
      </p>
    );
  return (
    <div className="grid gap-2 border-t border-line pt-4">
      {asking ? (
        <div role="alert" className="grid gap-2 rounded-[12px] bg-red/10 p-3 text-[13.5px]">
          <p className="font-semibold">{t('admin:ingredients.deleteConfirm')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`${button} text-red`}
              disabled={remove.isPending}
              onClick={() => remove.mutate([row.id], { onSuccess: onDeleted })}
            >
              {t('admin:ingredients.deleteYes')}
            </button>
            <button type="button" className={button} onClick={() => setAsking(false)}>
              {t('admin:cancel')}
            </button>
          </div>
          <SaveError error={remove.error} />
        </div>
      ) : (
        <div>
          <button type="button" className={`${button} text-red`} onClick={() => setAsking(true)}>
            {t('admin:ingredients.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

function Components() {
  const { t } = useTranslation();
  const rows = useAdmin('components').data ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <MasterDetail
      items={useLocalNames(rows)}
      selected={selected}
      onSelect={setSelected}
      onNew={() => setSelected('new')}
      newLabel={t('admin:components.new')}
      detail={
        selected ? (
          <ComponentForm
            key={selected}
            row={rows.find((r) => r.id === selected)}
            all={rows}
            onSaved={(r) => setSelected(r.id)}
          />
        ) : (
          <p className="text-soft">{t('admin:pick')}</p>
        )
      }
    />
  );
}

function ComponentForm({
  row,
  all,
  onSaved,
}: {
  row?: ComponentResponse;
  all: ComponentResponse[];
  onSaved: (r: ComponentResponse) => void;
}) {
  const { t, i18n } = useTranslation();
  const ingredients = useLocalNames(useAdmin('ingredients').data ?? []);
  const equipment = useAdmin('equipment').data ?? [];
  const names = useNames(row);
  const [omittable, setOmittable] = useState(row?.omittable ?? false);
  const [premixed, setPremixed] = useState(row?.premixed ?? false);
  const [suitableForSevere, setSuitable] = useState(row?.suitableForSevere ?? false);
  const [ingredientIds, setIngredientIds] = useState(row?.ingredientIds ?? []);
  const [equipmentIds, setEquipmentIds] = useState(row?.equipmentIds ?? []);
  const [childIds, setChildIds] = useState(row?.childIds ?? []);
  const [subs, setSubs] = useState(row?.substitutions ?? []);
  const others = useLocalNames(all).filter((c) => c.id !== row?.id);
  const save = useAdminSave((c, l, id: string | null, body: ComponentDraft) =>
    c.saveComponent(l, id, body),
  );
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(
          [
            row?.id ?? null,
            {
              ...names.body,
              omittable,
              premixed,
              suitableForSevere,
              ingredientIds,
              equipmentIds,
              childIds,
              substitutions: subs,
            },
          ],
          { onSuccess: onSaved },
        );
      }}
    >
      <h2 className="text-xl font-semibold">
        {row ? localName(row, i18n.language) : t('admin:components.new')}
      </h2>
      <NameFields names={names} />
      <div className="grid gap-2">
        <Toggle
          label={t('admin:components.omittable')}
          hint={t('admin:components.omittableHint')}
          checked={omittable}
          onChange={setOmittable}
        />
        <Toggle
          label={t('admin:components.premixed')}
          hint={t('admin:components.premixedHint')}
          checked={premixed}
          onChange={setPremixed}
        />
        <Toggle
          label={t('admin:components.suitableForSevere')}
          hint={t('admin:components.suitableForSevereHint')}
          checked={suitableForSevere}
          onChange={setSuitable}
        />
      </div>
      <CheckList
        label={t('admin:components.ingredients')}
        items={ingredients}
        value={ingredientIds}
        onChange={setIngredientIds}
      />
      <CheckList
        label={t('admin:components.children')}
        items={others}
        value={childIds}
        onChange={setChildIds}
      />
      <CheckList
        label={t('admin:components.substitutes')}
        items={others}
        value={subs.map((s) => s.replacementId)}
        onChange={(ids) =>
          setSubs(
            ids.map(
              (id) =>
                subs.find((s) => s.replacementId === id) ?? {
                  replacementId: id,
                  suitableForSevere: false,
                },
            ),
          )
        }
        extra={(c) => (
          <Toggle
            label={t('admin:components.substituteSevere')}
            checked={subs.find((s) => s.replacementId === c.id)?.suitableForSevere ?? false}
            onChange={(on) =>
              setSubs(
                subs.map((s) => (s.replacementId === c.id ? { ...s, suitableForSevere: on } : s)),
              )
            }
          />
        )}
      />
      <p className="-mt-2 text-[12.5px] text-soft">{t('admin:components.substitutesHint')}</p>
      <CheckList
        label={t('admin:components.equipment')}
        items={equipment}
        value={equipmentIds}
        onChange={setEquipmentIds}
      />
      <SaveError error={save.error} />
      <div>
        <button className={primary} disabled={save.isPending}>
          {t('admin:save')}
        </button>
      </div>
    </form>
  );
}

function Dishes() {
  const { t } = useTranslation();
  // Drinks have their own screen (Dranken).
  const rows = (useAdmin('dishes').data ?? []).filter((d) => !d.drink);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div className="grid gap-4">
      <Duplicates names={rows.map((r) => r.name)} />
      <MasterDetail
        items={useLocalNames(rows)}
        selected={selected}
        onSelect={setSelected}
        onNew={() => setSelected('new')}
        newLabel={t('admin:dishes.new')}
        detail={
          selected ? (
            <DishForm
              key={selected}
              row={rows.find((r) => r.id === selected)}
              onSaved={(r) => setSelected(r.id)}
              onDeleted={() => setSelected(null)}
            />
          ) : (
            <p className="text-soft">{t('admin:pick')}</p>
          )
        }
      />
    </div>
  );
}

/** Shown when dishes share a name, as after importing a menu twice: merges the identical ones. */
function Duplicates({ names }: { names: string[] }) {
  const { t } = useTranslation();
  const merge = useAdminSave((c, l) => c.mergeDuplicates(l));
  const keys = names.map((n) => n.trim().toLocaleLowerCase());
  const doubled = keys.length - new Set(keys).size;
  const done = merge.data;
  if (!doubled && !done) return null;
  return (
    <div className="grid gap-2 rounded-lg border border-amber/40 bg-amber/10 p-3 text-[13.5px]">
      {done ? (
        <>
          <p>{t('admin:duplicates.done', { dishes: done.dishes, components: done.components })}</p>
          {done.differing.length > 0 && (
            <p>{t('admin:duplicates.differing', { names: done.differing.join(', ') })}</p>
          )}
        </>
      ) : (
        <>
          <p>{t('admin:duplicates.found', { count: doubled })}</p>
          <button
            type="button"
            className={`${button} justify-self-start`}
            disabled={merge.isPending}
            onClick={() => merge.mutate([])}
          >
            {t('admin:duplicates.merge')}
          </button>
        </>
      )}
      <SaveError error={merge.error} />
    </div>
  );
}

function DishForm({
  row,
  onSaved,
  onDeleted,
}: {
  row?: DishResponse;
  onSaved: (r: DishResponse) => void;
  onDeleted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const components = useLocalNames(useAdmin('components').data ?? []);
  const names = useNames(row);
  const [course, setCourse] = useState(row?.course ?? 1);
  const [category, setCategory] = useState(row?.category ?? '');
  const [subcategory, setSubcategory] = useState(row?.subcategory ?? '');
  // Earlier choices, so the same category is not typed two ways.
  const known = useAdmin('dishes').data ?? [];
  const categories = [
    ...new Set(known.flatMap((d) => (!d.drink && d.category ? [d.category] : []))),
  ];
  const subcategories = [
    ...new Set(
      known.flatMap((d) => (d.category === category && d.subcategory ? [d.subcategory] : [])),
    ),
  ];
  const [price, setPrice] = useState(
    row?.priceCents != null ? (row.priceCents / 100).toFixed(2) : '',
  );
  const [vatRate, setVatRate] = useState<0 | 9 | 21>(
    row?.vatRate === 21 ? 21 : row?.vatRate === 0 ? 0 : 9,
  );
  const [parts, setParts] = useState(row?.componentIds ?? []);
  const [swapsOff, setSwapsOff] = useState(row?.swapsOff ?? []);
  const [adding, setAdding] = useState('');
  const save = useAdminSave((c, l, id: string | null, body: DishDraft) => c.saveDish(l, id, body));
  const nameOf = (id: string) => components.find((c) => c.id === id)?.name ?? id;
  const move = (i: number, by: number) => {
    const next = [...parts];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    setParts(next);
  };
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const cents = price.trim() ? Math.round(Number(price.replace(',', '.')) * 100) : null;
        save.mutate(
          [
            row?.id ?? null,
            {
              ...names.body,
              course,
              category: category.trim() || null,
              subcategory: subcategory.trim() || null,
              priceCents: Number.isFinite(cents) ? cents : null,
              vatRate,
              drink: false,
              componentIds: parts,
              swapsOff,
            },
          ],
          { onSuccess: onSaved },
        );
      }}
    >
      <h2 className="text-xl font-semibold">
        {row ? localName(row, i18n.language) : t('admin:dishes.new')}
      </h2>
      <NameFields names={names} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('admin:dishes.course')}>
          <input
            className={input}
            type="number"
            min={0}
            max={9}
            value={course}
            onChange={(e) => setCourse(Number(e.target.value))}
          />
        </Field>
        <NameSelect
          label={t('admin:dishes.category')}
          placeholder={t('admin:dishes.categoryHint')}
          options={categories}
          value={category}
          onChange={setCategory}
        />
        <NameSelect
          // A new category starts without subcategories.
          key={category}
          label={t('admin:dishes.subcategory')}
          placeholder={t('admin:dishes.subcategoryHint')}
          disabled={!category.trim()}
          options={subcategories}
          value={subcategory}
          onChange={setSubcategory}
        />
        <Field label={t('admin:dishes.price')}>
          <input
            className={input}
            inputMode="decimal"
            pattern={PRICE_PATTERN}
            title={t('admin:dishes.priceFormat')}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <Field label={t('admin:dishes.vat')}>
          <select
            className={input}
            value={vatRate}
            onChange={(e) => setVatRate(Number(e.target.value) as 0 | 9 | 21)}
          >
            {([9, 21, 0] as const).map((r) => (
              <option key={r} value={r}>
                {t(`admin:dishes.vat${r}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13.5px] font-medium text-soft">
          {t('admin:dishes.components')}
        </legend>
        <ol className="grid gap-1.5">
          {parts.map((id, i) => (
            <li
              key={id}
              className="flex items-center justify-between gap-2 rounded-[10px] border border-line px-3 py-1.5"
            >
              <span className="min-w-0">{nameOf(id)}</span>
              <span className="flex gap-1">
                <button
                  type="button"
                  className={button}
                  disabled={i === 0}
                  aria-label={t('admin:moveUp', { name: nameOf(id) })}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={button}
                  aria-label={t('admin:remove', { name: nameOf(id) })}
                  onClick={() => setParts(parts.filter((p) => p !== id))}
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ol>
        <div className="flex gap-2">
          <select
            className={input}
            aria-label={t('admin:dishes.addComponent')}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
          >
            <option value="">{t('admin:dishes.addComponent')}</option>
            {components
              .filter((c) => !parts.includes(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <button
            type="button"
            className={button}
            disabled={!adding}
            onClick={() => {
              setParts([...parts, adding]);
              setAdding('');
            }}
          >
            {t('admin:add')}
          </button>
        </div>
      </fieldset>
      <DishAlternatives parts={parts} off={swapsOff} onChange={setSwapsOff} />
      <SaveError error={save.error} />
      <div>
        <button className={primary} disabled={save.isPending || parts.length === 0}>
          {t('admin:save')}
        </button>
      </div>
      {row && <DeleteDish row={row} onDeleted={onDeleted} />}
    </form>
  );
}

/**
 * Two clicks: the button, then a yes that says what happens. The dish stays on a published card
 * until the next publish, and history keeps naming it (soft delete on the server).
 */
export function DeleteDish({ row, onDeleted }: { row: DishResponse; onDeleted: () => void }) {
  const { t, i18n } = useTranslation();
  const [asking, setAsking] = useState(false);
  const remove = useAdminSave((c, l, id: string) => c.deleteDish(l, id));
  return (
    <div className="grid gap-2 border-t border-line pt-4">
      {asking ? (
        <div role="alert" className="grid gap-2 rounded-[12px] bg-red/10 p-3 text-[13.5px]">
          <p className="font-semibold">
            {t('admin:dishes.deleteConfirm', { name: localName(row, i18n.language) })}
          </p>
          <p>{t('admin:dishes.deleteExplain')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`${button} text-red`}
              disabled={remove.isPending}
              onClick={() => remove.mutate([row.id], { onSuccess: onDeleted })}
            >
              {t('admin:dishes.deleteYes')}
            </button>
            <button type="button" className={button} onClick={() => setAsking(false)}>
              {t('admin:cancel')}
            </button>
          </div>
          <SaveError error={remove.error} />
        </div>
      ) : (
        <div>
          <button type="button" className={`${button} text-red`} onClick={() => setAsking(true)}>
            {t('admin:dishes.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * What this dish can swap: each ingredient with an alternative in stock, with a switch to turn
 * it off here (couscous already cooked in stock), and the whole parts set on a component.
 * A premixed part cannot be changed on the plate, so its ingredients are left out.
 */
function DishAlternatives({
  parts,
  off,
  onChange,
}: {
  parts: string[];
  off: string[];
  onChange: (v: string[]) => void;
}) {
  const { t } = useTranslation();
  const components = useLocalNames(useAdmin('components').data ?? []);
  const ingredients = useLocalNames(useAdmin('ingredients').data ?? []);
  const comp = (id: string) => components.find((c) => c.id === id);
  const ing = (id: string) => ingredients.find((i) => i.id === id);
  const ingredientIds = new Set<string>();
  const whole: { from: string; to: string }[] = [];
  const seen = new Set<string>();
  const walk = (id: string) => {
    const c = comp(id);
    if (!c || seen.has(id)) return;
    seen.add(id);
    if (c.premixed) return;
    c.ingredientIds.forEach((i) => ingredientIds.add(i));
    for (const sub of c.substitutions)
      whole.push({ from: c.name, to: comp(sub.replacementId)?.name ?? '…' });
    c.childIds.forEach(walk);
  };
  parts.forEach(walk);
  const swaps = [...ingredientIds].flatMap((id) => {
    const i = ing(id);
    return i && i.alternatives.length > 0 ? [i] : [];
  });
  if (swaps.length + whole.length === 0) return null;
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 text-[13.5px] font-medium text-soft">
        {t('admin:dishes.alternatives')}
      </legend>
      <p className="-mt-1 text-[12.5px] text-soft">{t('admin:dishes.alternativesHint')}</p>
      <div className="rounded-[10px] border border-line bg-card px-3 py-1">
        {swaps.map((i) => (
          <Toggle
            key={i.id}
            label={`${i.name} → ${i.alternatives.map((a) => ing(a.replacementId)?.name ?? '…').join(', ')}`}
            checked={!off.includes(i.id)}
            onChange={(on) => onChange(on ? off.filter((x) => x !== i.id) : [...off, i.id])}
          />
        ))}
        {whole.map((w) => (
          <p key={`${w.from}>${w.to}`} className="py-1 text-[14.5px]">
            {t('admin:dishes.alternativeWhole', w)}
          </p>
        ))}
      </div>
    </fieldset>
  );
}
