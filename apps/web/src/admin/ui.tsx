import type { AllergenResponse } from '@plateguard/contracts';
import { MIX_ALLERGENS, seasoningMix, vagueIngredient } from '@plateguard/domain';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client';
import { ChevronLeft } from '../components/icons';

/** A kind of food ("Zuivel") by either name, not one ingredient: it cannot be checked. */
export const vague = (i: { name: string; nameNl?: string | null }) =>
  !!(vagueIngredient(i.name) ?? vagueIngredient(i.nameNl ?? ''));

/** "Kruiden" by either name: fine to check, once the mix question is answered. */
export const mix = (i: { name: string; nameNl?: string | null }) =>
  seasoningMix(i.name) || seasoningMix(i.nameNl ?? '');

/**
 * The one question a herb or spice mix gets: which of the allergens that hide in mixes it holds.
 * `chosen` is undefined until answered; [] is "none of these". `fixed` are already listed.
 */
export function MixQuestion({
  allergens,
  fixed,
  chosen,
  onChange,
}: {
  allergens: AllergenResponse[];
  fixed: readonly string[];
  chosen: string[] | undefined;
  onChange: (codes: string[] | undefined) => void;
}) {
  const { t } = useTranslation();
  const box = 'flex min-h-11 items-center gap-2 text-[14px]';
  return (
    <fieldset className="grid gap-1 rounded-lg bg-amber/10 p-3">
      <legend className="float-left mb-1 text-[13.5px] font-medium">
        {t('admin:ingredients.mixQuestion')}
      </legend>
      <div className="flex flex-wrap gap-x-4">
        {MIX_ALLERGENS.map((code) => {
          const on = fixed.includes(code) || !!chosen?.includes(code);
          return (
            <label key={code} className={box}>
              <input
                type="checkbox"
                className="size-5"
                checked={on}
                disabled={fixed.includes(code)}
                onChange={() => {
                  const next = on
                    ? (chosen ?? []).filter((c) => c !== code)
                    : [...(chosen ?? []), code];
                  onChange(next.length ? next : undefined);
                }}
              />
              {allergenLabel(allergens, code)}
            </label>
          );
        })}
        <label className={box}>
          <input
            type="checkbox"
            className="size-5"
            checked={chosen?.length === 0}
            onChange={(e) => onChange(e.target.checked ? [] : undefined)}
          />
          {t('admin:ingredients.mixNone')}
        </label>
      </div>
    </fieldset>
  );
}

export const input =
  'min-h-12 w-full min-w-0 rounded-[10px] border-[1.5px] border-line-input bg-card px-3.5 text-base font-medium text-ink';
const base =
  'press inline-flex min-h-12 min-w-11 items-center justify-center gap-2 rounded-[10px] px-5 text-center text-base font-semibold no-underline disabled:cursor-default';
const off = 'disabled:bg-line/60 disabled:text-soft disabled:shadow-none';
export const button = `${base} bg-card text-ink shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)] hover:enabled:bg-hover ${off}`;
/** A secondary action that adds something: visible, but quieter than the one main action. */
export const primarySoft = `${base} bg-green text-on-green hover:enabled:bg-green-hover ${off}`;
/** The one action that moves the work forward: saffron. */
export const primary = `${base} bg-signal text-on-signal hover:enabled:brightness-105 ${off}`;
export const danger = `${base} bg-card text-red shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--pg-red)_50%,transparent)] hover:enabled:bg-hover ${off}`;
/** A service screen as high as the window from a laptop up: only the lists inside it scroll. */
export const fillScreen = 'lg:flex lg:h-[calc(var(--app-h)-56px)] lg:flex-col';
/** The white surface everything sits on. */
export const panel = 'rounded-[16px] bg-card shadow-card';

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1 text-[13.5px] font-medium text-soft">
      {label}
      {children}
      {hint && <span className="text-[12.5px] font-normal">{hint}</span>}
    </label>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-h-8 items-start gap-2.5 py-0.5 text-[14.5px]">
      <input
        type="checkbox"
        className="mt-0.5 size-5 shrink-0 accent-[var(--pg-brand)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        {label}
        {hint && <span className="block text-[12.5px] text-soft">{hint}</span>}
      </span>
    </label>
  );
}

/** "Glutenbevattende granen (tarwe)": a subtype alone reads as if it were not gluten. */
export function allergenLabel(allergens: AllergenResponse[], code: string): string {
  const a = allergens.find((x) => x.code === code);
  let root = a;
  while (root?.parent) root = allergens.find((x) => x.code === root!.parent);
  if (!a || !root || root === a) return a?.name ?? code;
  return `${root.name} (${a.name.toLocaleLowerCase()})`;
}

/** Allergen chips, subtypes indented under their group. */
export function AllergenPicker({
  label,
  allergens,
  value,
  onChange,
}: {
  label: string;
  allergens: AllergenResponse[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const toggle = (code: string) =>
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  const groups = allergens.filter((a) => !a.parent);
  // Every level: spelt sits under wheat, under gluten.
  const below = (code: string): AllergenResponse[] =>
    allergens.filter((a) => a.parent === code).flatMap((a) => [a, ...below(a.code)]);
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 text-[13.5px] font-medium text-soft">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {groups.flatMap((g) =>
          [g, ...below(g.code)].map((a) => (
            <button
              key={a.code}
              type="button"
              aria-pressed={value.includes(a.code)}
              onClick={() => toggle(a.code)}
              className={`press min-h-11 rounded-[10px] border-[1.5px] px-3.5 text-base font-semibold ${
                value.includes(a.code)
                  ? 'border-transparent bg-green text-on-green'
                  : 'border-line-strong bg-card text-ink hover:bg-hover'
              } ${a.parent ? 'italic' : ''}`}
            >
              {a.name}
            </button>
          )),
        )}
      </div>
    </fieldset>
  );
}

/** A searchable list of checkboxes, for picking ingredients or components. */
export function CheckList<T extends { id: string; name: string }>({
  label,
  items,
  value,
  onChange,
  extra,
}: {
  label: string;
  items: T[];
  value: string[];
  onChange: (v: string[]) => void;
  extra?: (item: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const shown = items.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 text-[13.5px] font-medium text-soft">
        {label} <span className="font-normal">({value.length})</span>
      </legend>
      {items.length > 8 && (
        <input
          className={input}
          placeholder={t('admin:filter')}
          aria-label={`${t('admin:filter')}: ${label}`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      <div className="max-h-64 overflow-y-auto overscroll-contain rounded-[10px] border border-line bg-card px-3 py-1">
        {shown.length === 0 && <p className="py-2 text-[13.5px] text-soft">{t('admin:none')}</p>}
        {shown.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-x-2 py-1">
            <Toggle
              label={i.name}
              checked={value.includes(i.id)}
              onChange={(on) => onChange(on ? [...value, i.id] : value.filter((id) => id !== i.id))}
            />
            {value.includes(i.id) && extra?.(i)}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * A list on the left, the editor on the right. On a phone there is no room for both: the list
 * shows until you pick one, then the editor takes the screen with a way back to the list.
 */
export function MasterDetail({
  items,
  selected,
  onSelect,
  onNew,
  newLabel,
  detail,
}: {
  items: { id: string; name: string; meta?: ReactNode }[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Leave out for a list that cannot gain items here. */
  onNew?: () => void;
  newLabel?: string;
  detail: ReactNode;
}) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  // Opening an item on a phone replaces the list, so start the editor at the top.
  useEffect(() => {
    if (selected && window.matchMedia?.('(max-width: 1023px)').matches) window.scrollTo(0, 0);
  }, [selected]);
  const query = q.trim().toLowerCase();
  const shown = query ? items.filter((i) => i.name.toLowerCase().includes(query)) : items;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] ">
      <div
        className={`flex flex-col gap-2.5 lg:sticky lg:top-6 lg:max-h-[calc(var(--app-h,100dvh)-48px)] ${selected ? 'max-lg:hidden' : ''}`}
      >
        {onNew && (
          <button type="button" className={primarySoft} onClick={onNew}>
            + {newLabel}
          </button>
        )}
        {items.length > 10 && (
          <input
            type="search"
            className={input}
            placeholder={t('admin:filter')}
            aria-label={t('admin:filter')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        )}
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[16px] bg-card shadow-card">
          {shown.length === 0 && (
            <li className="px-3.5 py-3 text-[14px] text-soft">{t('admin:none')}</li>
          )}
          {shown.map((i) => (
            <li key={i.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                aria-current={selected === i.id}
                onClick={() => onSelect(i.id)}
                className={`flex min-h-14 w-full items-center justify-between gap-3 px-5 py-3 text-left text-base font-semibold transition-colors duration-150 ${
                  selected === i.id ? 'bg-brand-soft' : 'hover:bg-hover active:bg-hover'
                }`}
              >
                <span className="min-w-0">{i.name}</span>
                {i.meta}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <section
        className={`min-w-0 rounded-[18px] bg-card p-4 shadow-card sm:p-6 ${selected ? '' : 'max-lg:hidden'}`}
      >
        {selected && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="-mt-1 mb-2 -ml-1 inline-flex min-h-10 items-center gap-0.5 font-medium text-brand-ink lg:hidden"
          >
            <ChevronLeft width={20} height={20} />
            {t('admin:backToList')}
          </button>
        )}
        {detail}
      </section>
    </div>
  );
}

/** A list or page that did not load: not a save, so never says "not saved". */
export function LoadError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <p role="alert" className="text-[14px] font-medium text-red">
      {t('common:loadError')}
    </p>
  );
}

/** The error code of a failed save, as a sentence. */
export function SaveError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error) return null;
  const code = error instanceof ApiError ? error.code : 'HTTP_ERROR';
  return (
    <p role="alert" className="text-[14px] font-medium text-red">
      {t(`admin:errors.${code}`, { defaultValue: t('common:saveError') })}
    </p>
  );
}

/** A price in euros as typed: 4,50 or 4.50. The browser refuses anything else before saving. */
export const PRICE_PATTERN = '\\d+([.,]\\d{1,2})?';

/** The select's value for "New...": no real name can be this. */
const NEW = '__new__';

/**
 * Pick one of the names already used (a category, a subcategory), or add a new one. A select, so
 * the same category is never typed two ways; "New..." opens a field for the new name.
 */
export function NameSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(() => !!value && !options.includes(value));
  return (
    <div className="grid content-start gap-1.5">
      <Field label={label}>
        <select
          className={input}
          disabled={disabled}
          value={adding ? NEW : value}
          onChange={(e) => {
            const v = e.target.value;
            setAdding(v === NEW);
            onChange(v === NEW ? '' : v);
          }}
        >
          <option value="">{t('admin:nameSelect.none')}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          <option value={NEW}>{t('admin:nameSelect.new')}</option>
        </select>
      </Field>
      {adding && (
        <input
          className={input}
          autoFocus
          aria-label={t('admin:nameSelect.newName', { label })}
          placeholder={placeholder}
          maxLength={120}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
