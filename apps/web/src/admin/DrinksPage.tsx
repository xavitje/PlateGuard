import {
  localName,
  type DishDraft,
  type DishResponse,
  type ImportedDrink,
} from '@plateguard/contracts';
import { missingAllergens } from '@plateguard/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdminClient } from '../api/client';
import { Upload } from '../components/icons';
import { euro } from '../money';
import { useClient, useLocationId } from '../service/ServiceProvider';
import { PageHeader } from '../shell/TabsLayout';
import { useAdmin, useAdminSave, useAllergens } from './hooks';
import { toBase64 } from './MenuImport';
import { DeleteDish, NameFields, useLocalNames, useNames } from './RecipesPage';
import {
  allergenLabel,
  AllergenPicker,
  button,
  Field,
  input,
  MasterDetail,
  NameSelect,
  PRICE_PATTERN,
  primary,
  SaveError,
  Toggle,
} from './ui';

const key = (s: string) => s.trim().toLocaleLowerCase();

/**
 * Saves the checked drinks. A drink whose name is already there is left alone, so scanning the
 * same card twice adds nothing twice. Each gets the allergens its name suggests (beer: gluten),
 * unchecked until the owner checks the label. Returns how many were added.
 */
export async function importDrinks(
  admin: AdminClient,
  loc: string,
  drinks: ImportedDrink[],
  existing: DishResponse[],
): Promise<number> {
  const known = new Set(existing.flatMap((d) => [key(d.name), key(d.nameNl ?? '')]));
  let added = 0;
  for (const d of drinks) {
    if (known.has(key(d.name)) || (d.nameNl && known.has(key(d.nameNl)))) continue;
    const expected = missingAllergens({ ...d, contains: [], mayContain: [] });
    await admin.saveDish(loc, null, {
      ...d,
      drink: true,
      contains: expected.contains,
      mayContain: expected.mayContain,
      componentIds: [],
    });
    known.add(key(d.name));
    added++;
  }
  return added;
}

/**
 * Beheer > Menu > Dranken: the drinks card. Drinks are on no timed card and have no course:
 * they can be rung up all day, at the table and at the bar. Also reads a drinks menu in.
 */
export function DrinksPage() {
  const { t } = useTranslation();
  const rows = (useAdmin('dishes').data ?? []).filter((d) => d.drink);
  const [selected, setSelected] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const items = useLocalNames(rows)
    .sort((a, b) => (a.category ?? '').localeCompare(b.category ?? ''))
    .map((d) => ({
      ...d,
      meta: (
        <span className="shrink-0 text-[13px] text-soft tabular-nums">
          {[d.category, d.priceCents !== null && euro(d.priceCents)].filter(Boolean).join(' · ')}
        </span>
      ),
    }));
  return (
    <>
      <PageHeader
        title={t('admin:nav.drinks')}
        description={t('admin:drinks.intro')}
        actions={
          <button type="button" className={button} onClick={() => setScanning(!scanning)}>
            <Upload width={18} height={18} className="mr-1.5 inline" />
            {t('admin:drinks.scan')}
          </button>
        }
      />
      {scanning && <DrinkScan existing={rows} onDone={() => setScanning(false)} />}
      <MasterDetail
        items={items}
        selected={selected}
        onSelect={setSelected}
        onNew={() => setSelected('new')}
        newLabel={t('admin:drinks.new')}
        detail={
          selected ? (
            <DrinkForm
              key={selected}
              row={rows.find((r) => r.id === selected)}
              known={rows}
              onSaved={(r) => setSelected(r.id)}
              onDeleted={() => setSelected(null)}
            />
          ) : (
            <p className="text-soft">{t('admin:pick')}</p>
          )
        }
      />
    </>
  );
}

function DrinkForm({
  row,
  known,
  onSaved,
  onDeleted,
}: {
  row?: DishResponse;
  known: DishResponse[];
  onSaved: (r: DishResponse) => void;
  onDeleted: () => void;
}) {
  const { t, i18n } = useTranslation();
  const names = useNames(row);
  const [category, setCategory] = useState(row?.category ?? '');
  const [price, setPrice] = useState(
    row?.priceCents != null ? (row.priceCents / 100).toFixed(2) : '',
  );
  const [vatRate, setVatRate] = useState<0 | 9 | 21>(
    row?.vatRate === 21 ? 21 : row?.vatRate === 0 ? 0 : 9,
  );
  const allergens = useAllergens().data ?? [];
  const [contains, setContains] = useState(row?.contains ?? []);
  const [mayContain, setMayContain] = useState(row?.mayContain ?? []);
  const [checked, setChecked] = useState(row?.allergensChecked ?? false);
  const [autoFilled, setAutoFilled] = useState(false);
  // What the name suggests (pils: gluten) and is not listed. "Glutenvrij bier" suggests none.
  const expected = missingAllergens({ ...names.body, contains, mayContain });
  const fill = () => {
    if (row || expected.contains.length + expected.mayContain.length === 0) return;
    setContains([...contains, ...expected.contains]);
    setMayContain([...mayContain, ...expected.mayContain]);
    setAutoFilled(true);
  };
  const categories = [...new Set(known.flatMap((d) => (d.category ? [d.category] : [])))];
  const save = useAdminSave((c, l, id: string | null, body: DishDraft) => c.saveDish(l, id, body));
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
              category: category.trim() || null,
              priceCents: Number.isFinite(cents) ? cents : null,
              vatRate,
              drink: true,
              // Typed and saved with Enter, before the name field lost focus: still filled in.
              contains: row || autoFilled ? contains : [...contains, ...expected.contains],
              mayContain: row || autoFilled ? mayContain : [...mayContain, ...expected.mayContain],
              allergensChecked: checked,
              componentIds: row?.componentIds ?? [],
            },
          ],
          { onSuccess: onSaved },
        );
      }}
    >
      <h2 className="text-xl font-semibold">
        {row ? localName(row, i18n.language) : t('admin:drinks.new')}
      </h2>
      <NameFields names={names} onBlur={fill} />
      <div className="grid gap-3 sm:grid-cols-3">
        <NameSelect
          label={t('admin:dishes.category')}
          placeholder={t('admin:drinks.categoryHint')}
          options={categories}
          value={category}
          onChange={setCategory}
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
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-[12px] bg-amber/10 p-3 text-[13.5px]"
        >
          <span className="font-semibold text-amber">
            {t('admin:drinks.expected', {
              allergens: expected.contains.map((c) => allergenLabel(allergens, c)).join(', '),
            })}
          </span>
          <button
            type="button"
            className={button}
            onClick={() => setContains([...contains, ...expected.contains])}
          >
            {t('admin:ingredients.libraryAdd')}
          </button>
        </div>
      )}
      <p className="text-[13.5px] text-soft">{t('admin:drinks.variantHint')}</p>
      <Toggle
        label={t('admin:drinks.allergensChecked')}
        hint={t('admin:drinks.allergensCheckedHint')}
        checked={checked}
        onChange={setChecked}
      />
      <SaveError error={save.error} />
      <div>
        <button className={primary} disabled={save.isPending}>
          {t('admin:save')}
        </button>
      </div>
      {row && <DeleteDish row={row} onDeleted={onDeleted} />}
    </form>
  );
}

/** Photo or PDF of a drinks menu in, checked drinks out. */
function DrinkScan({ existing, onDone }: { existing: DishResponse[]; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const loc = useLocationId();
  const qc = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [drinks, setDrinks] = useState<ImportedDrink[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const known = new Set(existing.flatMap((d) => [key(d.name), key(d.nameNl ?? '')]));
  const isKnown = (d: ImportedDrink) => known.has(key(d.name)) || known.has(key(d.nameNl ?? ''));
  const read = useMutation({
    mutationFn: async () => {
      const body = { files: await Promise.all(files.map(toBase64)) };
      if (body.files.reduce((n, f) => n + f.data.length, 0) > 4_000_000)
        throw new Error('TOO_LARGE');
      return client.admin.importDrinks(loc!, body);
    },
    onSuccess: (p) => {
      setDrinks(p.drinks);
      setPicked(new Set(p.drinks.flatMap((d, i) => (isKnown(d) ? [] : [i]))));
    },
  });
  const save = useMutation({
    mutationFn: () =>
      importDrinks(
        client.admin,
        loc!,
        drinks!.filter((_, i) => picked.has(i)),
        existing,
      ),
    onSuccess: () => {
      setDrinks(null);
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['admin'] }),
        qc.invalidateQueries({ queryKey: ['menu', loc] }),
      ]);
    },
  });
  return (
    <section
      aria-label={t('admin:drinks.scan')}
      className="mb-5 grid max-w-3xl gap-4 rounded-[18px] bg-card p-4 shadow-card sm:p-5"
    >
      <p className="text-soft">{t('admin:drinks.scanIntro')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className={`${button} inline-flex cursor-pointer items-center gap-2`}>
          <Upload width={18} height={18} />
          {t('admin:import.choose')}
          <input
            type="file"
            multiple
            aria-label={t('admin:import.files')}
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            onChange={(e) => setFiles([...(e.target.files ?? [])])}
          />
        </label>
        <span className="min-w-0 truncate text-[13.5px] text-soft">
          {files.length === 0 ? t('admin:import.noFiles') : files.map((f) => f.name).join(', ')}
        </span>
        <button
          type="button"
          className={primary}
          disabled={files.length === 0 || read.isPending}
          onClick={() => read.mutate()}
        >
          {read.isPending ? t('admin:import.reading') : t('admin:import.read')}
        </button>
      </div>
      {read.error?.message === 'TOO_LARGE' ? (
        <p className="text-[13.5px] text-red">{t('admin:import.tooLarge')}</p>
      ) : (
        <SaveError error={read.error} />
      )}
      {save.isSuccess && !drinks && (
        <p className="rounded-lg bg-green/10 p-3 text-[13.5px]">
          {t('admin:drinks.added', { count: save.data })}
        </p>
      )}
      {drinks && (
        <>
          <p className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-[13.5px]">
            {t('admin:drinks.check')}
          </p>
          {drinks.length === 0 && <p className="text-soft">{t('admin:drinks.none')}</p>}
          <ul className="grid gap-1.5">
            {drinks.map((d, i) => (
              <li key={i}>
                <label className="flex items-baseline gap-2">
                  <input
                    type="checkbox"
                    checked={picked.has(i)}
                    onChange={() => {
                      const next = new Set(picked);
                      if (!next.delete(i)) next.add(i);
                      setPicked(next);
                    }}
                  />
                  <span className="font-semibold">{localName(d, i18n.language)}</span>
                  <span className="text-[13px] text-soft">
                    {[
                      d.category,
                      d.priceCents !== null && euro(d.priceCents),
                      t(`admin:dishes.vat${d.vatRate}`),
                      isKnown(d) && t('admin:drinks.known'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <SaveError error={save.error} />
          <div className="flex gap-3">
            <button
              type="button"
              className={primary}
              disabled={picked.size === 0 || save.isPending}
              onClick={() => save.mutate()}
            >
              {t('admin:drinks.save', { count: picked.size })}
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setDrinks(null);
                onDone();
              }}
            >
              {t('admin:import.cancel')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
