import { localName, type ImportedDish, type MenuImportInput } from '@plateguard/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdminClient } from '../api/client';
import { Upload } from '../components/icons';
import { useClient, useLocationId } from '../service/ServiceProvider';
import { useAdmin, useAllergens } from './hooks';
import { button, input, primary, SaveError, vague } from './ui';
import { euro } from '../money';

type File64 = MenuImportInput['files'][number];
const key = (s: string) => s.trim().toLocaleLowerCase();

/**
 * Saves the checked dishes as recipes (a dish already there by name is put on the card as it is) and puts them on the menu draft. Every new ingredient is
 * unverified, so the dishes stay UNKNOWN for guests until someone checks the allergens. Existing
 * ingredients with the same name are used as they are; nothing is published.
 */
export async function importDishes(
  admin: AdminClient,
  loc: string,
  dishes: ImportedDish[],
  /** The card the dishes go on; the first card when left out. */
  menuId?: string,
) {
  // Known by either name or a synonym: "Butter" or "Roomboter" is the butter already there.
  const ingredients = new Map(
    (await admin.ingredients(loc)).flatMap((i) =>
      [i.name, i.nameNl ?? '', ...i.synonyms].filter(Boolean).map((n) => [key(n), i.id] as const),
    ),
  );
  // Same name and same ingredients: one component (the fries of three dishes), also one already
  // there. Only then: a same-named one with other ingredients would tell guests the wrong thing.
  const sig = (name: string, ingredientIds: string[]) =>
    `${key(name)}|${[...ingredientIds].sort().join()}`;
  const components = new Map(
    (await admin.components(loc)).map((c) => [sig(c.name, c.ingredientIds), c.id] as const),
  );
  // A dish already in Receptuur by that name is used as it is, not made again.
  const existing = new Map(
    (await admin.dishes(loc)).flatMap((d) =>
      [d.name, d.nameNl ?? ''].filter(Boolean).map((n) => [key(n), d.id] as const),
    ),
  );
  const dishIds: string[] = [];
  let reused = 0;
  for (const dish of dishes) {
    const known = existing.get(key(dish.name)) ?? existing.get(key(dish.nameNl ?? ''));
    if (known) {
      if (!dishIds.includes(known)) dishIds.push(known);
      reused++;
      continue;
    }
    const componentIds: string[] = [];
    for (const c of dish.components) {
      const ingredientIds: string[] = [];
      for (const i of c.ingredients) {
        let id = ingredients.get(key(i.name)) ?? ingredients.get(key(i.nameNl ?? ''));
        if (!id) {
          id = (
            await admin.saveIngredient(loc, null, {
              name: i.name,
              nameNl: i.nameNl,
              contains: i.contains,
              mayContain: i.mayContain,
              verified: false,
            })
          ).id;
          ingredients.set(key(i.name), id);
        }
        if (!ingredientIds.includes(id)) ingredientIds.push(id);
      }
      const ck = sig(c.name, ingredientIds);
      let cid = components.get(ck);
      if (!cid) {
        cid = (
          await admin.saveComponent(loc, null, { name: c.name, nameNl: c.nameNl, ingredientIds })
        ).id;
        components.set(ck, cid);
      }
      if (!componentIds.includes(cid)) componentIds.push(cid);
    }
    const saved = await admin.saveDish(loc, null, {
      name: dish.name,
      nameNl: dish.nameNl,
      category: dish.category,
      priceCents: dish.priceCents,
      componentIds,
    });
    dishIds.push(saved.id);
  }
  const draft = await admin.menuDraft(loc, menuId);
  await admin.setMenuItems(
    loc,
    [...draft.dishIds, ...dishIds.filter((id) => !draft.dishIds.includes(id))],
    draft.menuId,
  );
  return { added: dishes.length - reused, reused };
}

/** Photos are made smaller first: phone photos are too big for one request. */
export async function toBase64(file: File): Promise<File64> {
  if (file.type === 'application/pdf') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { mediaType: 'application/pdf', data: btoa(bin) };
  }
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.85);
  return { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
}

/** Beheer > Receptuur > Menu importeren: photo or PDF in, checked dishes out as a draft. */
export function MenuImport({ onReview }: { onReview: () => void }) {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const loc = useLocationId();
  const qc = useQueryClient();
  const names = new Map((useAllergens().data ?? []).map((a) => [a.code, a.name]));
  const [files, setFiles] = useState<File[]>([]);
  const [dishes, setDishes] = useState<ImportedDish[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const cards = useAdmin('menus').data ?? [];
  const [cardId, setCardId] = useState('');
  // A new card for these dishes, such as "Lunch" next to an existing dinner card.
  const [newCard, setNewCard] = useState('');
  const making = cardId === 'new';
  const read = useMutation({
    mutationFn: async () => {
      const body = { files: await Promise.all(files.map(toBase64)) };
      if (body.files.reduce((n, f) => n + f.data.length, 0) > 4_000_000)
        throw new Error('TOO_LARGE');
      return client.admin.importMenu(loc!, body);
    },
    onSuccess: (p) => {
      setDishes(p.dishes);
      setPicked(new Set(p.dishes.map((_, i) => i)));
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      let menuId = cardId || undefined;
      if (making) {
        const list = await client.admin.createMenu(loc!, { name: newCard.trim() });
        menuId = list.find((c) => !cards.some((o) => o.id === c.id))?.id;
      }
      return importDishes(
        client.admin,
        loc!,
        dishes!.filter((_, i) => picked.has(i)),
        menuId,
      );
    },
    onSuccess: () => {
      setDishes(null);
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['admin'] }),
        qc.invalidateQueries({ queryKey: ['menu', loc] }),
      ]);
    },
  });

  return (
    <div className="grid max-w-3xl gap-4">
      <p className="text-soft">{t('admin:import.intro')}</p>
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
      {save.isSuccess && !dishes && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-green/10 p-3 text-[13.5px]">
          <p>
            {t('admin:import.done', { count: save.data.added })}
            {save.data.reused > 0 && ` ${t('admin:import.reused', { count: save.data.reused })}`}
          </p>
          <button className={primary} onClick={onReview}>
            {t('admin:import.review')}
          </button>
        </div>
      )}
      {dishes && (
        <>
          <p className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-[13.5px]">
            {t('admin:import.check')}
          </p>
          {dishes.length === 0 && <p className="text-soft">{t('admin:import.none')}</p>}
          <ul className="grid gap-3">
            {dishes.map((d, i) => (
              <li key={i} className="rounded-lg border border-line p-3">
                <label className="flex items-baseline gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={picked.has(i)}
                    onChange={() => {
                      const next = new Set(picked);
                      if (!next.delete(i)) next.add(i);
                      setPicked(next);
                    }}
                  />
                  {localName(d, i18n.language)}
                  <span className="text-[13px] font-normal text-soft">
                    {[d.category, d.priceCents !== null && euro(d.priceCents)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </label>
                {d.description && <p className="mt-1 text-[13px] text-soft">{d.description}</p>}
                <ul className="mt-2 grid gap-1 text-[13.5px]">
                  {d.components.map((c, j) => (
                    <li key={j}>
                      <span className="font-medium">{localName(c, i18n.language)}:</span>{' '}
                      {c.ingredients
                        .map((ing) => {
                          const all = [
                            ...ing.contains.map((a) => names.get(a) ?? a),
                            ...ing.mayContain.map(
                              (a) => `${t('admin:import.may')} ${names.get(a) ?? a}`,
                            ),
                          ];
                          const name = vague(ing)
                            ? `${localName(ing, i18n.language)} ⚠ ${t('admin:ingredients.vagueBadge')}`
                            : localName(ing, i18n.language);
                          return `${name} (${all.length ? all.join(', ') : t('admin:ingredients.noAllergens')})`;
                        })
                        .join(', ')}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {cards.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[14px]">
              <label className="flex flex-wrap items-center gap-2">
                {t('admin:import.card')}
                <select
                  className={`${input} w-auto`}
                  value={cardId || cards[0]!.id}
                  onChange={(e) => setCardId(e.target.value)}
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="new">{t('admin:import.newCard')}</option>
                </select>
              </label>
              {making && (
                <input
                  className={`${input} w-auto`}
                  aria-label={t('admin:menu.cards.name')}
                  placeholder={t('admin:import.newCardHint')}
                  value={newCard}
                  onChange={(e) => setNewCard(e.target.value)}
                />
              )}
            </div>
          )}
          <SaveError error={save.error} />
          <div className="flex gap-3">
            <button
              className={primary}
              disabled={picked.size === 0 || save.isPending || (making && !newCard.trim())}
              onClick={() => save.mutate()}
            >
              {t('admin:import.save', { count: picked.size })}
            </button>
            <button className={button} onClick={() => setDishes(null)}>
              {t('admin:import.cancel')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
