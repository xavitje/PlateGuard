import type { MenuCardSummary, MenuDraftResponse } from '@plateguard/contracts';
import { nextPeriod, onDay, serviceDay } from '@plateguard/domain';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClient, useLocationId } from '../service/ServiceProvider';
import { segmentItem, segmentTrack } from '../components/segment';
import { useAdmin, useAdminSave, useAllergenCard, useAllergens, useCan } from './hooks';
import { allergenLabel, button, Field, input, primary, SaveError, Toggle } from './ui';
import { PageHeader } from '../shell/TabsLayout';

/** One card's draft and versions. */
function useMenuDraft(menuId: string | undefined) {
  const client = useClient();
  const loc = useLocationId();
  return useQuery({
    queryKey: ['admin', 'menuDraft', loc, menuId],
    queryFn: () => client.admin.menuDraft(loc!, menuId),
    enabled: !!loc && !!menuId,
  });
}

/** Breakfast, lunch, dinner: the cards, which one is open, and a new one. */
function CardPicker({
  cards,
  open,
  onOpen,
}: {
  cards: MenuCardSummary[];
  open: string;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [today] = useState(() => serviceDay(Date.now()));
  const add = useAdminSave((c, l) =>
    c.createMenu(l, { name: t('admin:menu.cards.newName', { n: cards.length + 1 }) }),
  );
  return (
    <div data-tour="menu-cards" className="flex flex-wrap items-center gap-2">
      <div role="tablist" aria-label={t('admin:menu.cards.title')} className={segmentTrack}>
        {cards.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={c.id === open}
            className={segmentItem(c.id === open)}
            onClick={() => onOpen(c.id)}
          >
            {c.name}
            {!onDay(c, today) && (
              <span className="ml-1.5 font-normal text-soft">
                ·{' '}
                {t(
                  c.endsOn && c.endsOn < today
                    ? 'admin:menu.cards.ended'
                    : 'admin:menu.cards.later',
                )}
              </span>
            )}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={button}
        disabled={add.isPending}
        onClick={() => add.mutate([], { onSuccess: (list) => onOpen(list.at(-1)!.id) })}
      >
        + {t('admin:menu.cards.new')}
      </button>
      <SaveError error={add.error} />
    </div>
  );
}

/** A card's name and the times service opens it by itself. */
function CardSettings({
  card,
  known,
  onDeleted,
  onCopied,
}: {
  card: MenuCardSummary;
  /** The ids of all cards now, to open the copy. */
  known: string[];
  onDeleted: () => void;
  onCopied: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(card.name);
  const [from, setFrom] = useState(card.from ?? '');
  const [until, setUntil] = useState(card.until ?? '');
  const [startsOn, setStartsOn] = useState(card.startsOn ?? '');
  const [endsOn, setEndsOn] = useState(card.endsOn ?? '');
  const save = useAdminSave((c, l) =>
    c.updateMenu(l, card.id, {
      name,
      from: from || null,
      until: until || null,
      startsOn: startsOn || null,
      endsOn: endsOn || null,
    }),
  );
  // Next week's card: same dishes and times, the next period, published on its own.
  const copy = useAdminSave((c, l) =>
    c.copyMenu(l, card.id, {
      name: t('admin:menu.cards.copyName', { name: card.name }),
      from: card.from,
      until: card.until,
      ...nextPeriod(card),
    }),
  );
  const remove = useAdminSave((c, l) => c.deleteMenu(l, card.id));
  const half = !from !== !until;
  const backwards = !!startsOn && !!endsOn && endsOn < startsOn;
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate([]);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Field label={t('admin:menu.cards.name')}>
          <input
            className={input}
            value={name}
            required
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label={t('admin:menu.cards.from')}>
          <input
            type="time"
            className={input}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label={t('admin:menu.cards.until')}>
          <input
            type="time"
            className={input}
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
        </Field>
      </div>
      <p className="text-[13px] text-soft">{t('admin:menu.cards.timesHint')}</p>
      {half && <p className="text-[13.5px] text-red">{t('admin:menu.cards.bothTimes')}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('admin:menu.cards.startsOn')}>
          <input
            type="date"
            className={input}
            value={startsOn}
            onChange={(e) => setStartsOn(e.target.value)}
          />
        </Field>
        <Field label={t('admin:menu.cards.endsOn')}>
          <input
            type="date"
            className={input}
            value={endsOn}
            min={startsOn || undefined}
            onChange={(e) => setEndsOn(e.target.value)}
          />
        </Field>
      </div>
      <p className="text-[13px] text-soft">{t('admin:menu.cards.datesHint')}</p>
      {backwards && <p className="text-[13.5px] text-red">{t('admin:menu.cards.endsBefore')}</p>}
      <SaveError error={save.error ?? copy.error ?? remove.error} />
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={save.isPending || half || backwards || !name.trim()}>
          {t('admin:save')}
        </button>
        <button
          type="button"
          className={button}
          disabled={copy.isPending}
          onClick={() =>
            copy.mutate([], {
              onSuccess: (list) => {
                const added = list.find((c) => !known.includes(c.id));
                if (added) onCopied(added.id);
              },
            })
          }
        >
          {card.startsOn && card.endsOn
            ? t('admin:menu.cards.copyNext')
            : t('admin:menu.cards.copy')}
        </button>
        {!card.published && (
          <button
            type="button"
            className={button}
            disabled={remove.isPending}
            onClick={() => remove.mutate([], { onSuccess: onDeleted })}
          >
            {t('admin:menu.cards.delete')}
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * Which dishes are on the menu, and publishing. Service works from the published version, so
 * recipe and menu edits reach the floor only when someone publishes.
 */
export function MenuPage() {
  const { t, i18n } = useTranslation();
  const allergens = useAllergens().data ?? [];
  const allergenName = (code: string) => allergenLabel(allergens, code);
  const can = useCan();
  const cards = useAdmin('menus').data;
  const [picked, setPicked] = useState<string | null>(null);
  const card = cards?.find((c) => c.id === picked) ?? cards?.[0];
  const menuId = card?.id;
  const draft = useMenuDraft(menuId).data;
  // Drinks are rung up from the table, not put on the allergen menu.
  const allDishes = useAdmin('dishes').data ?? [];
  const dishes = allDishes.filter((d) => !d.drink);
  const drinkCount = allDishes.length - dishes.length;
  const setItems = useAdminSave(
    (c, l, ids: string[]) => c.setMenuItems(l, ids, menuId),
    (qc, loc, [ids]) =>
      qc.setQueryData<MenuDraftResponse>(['admin', 'menuDraft', loc, menuId], (d) =>
        d ? { ...d, dishIds: ids } : d,
      ),
  );
  const publish = useAdminSave((c, l) => c.publishMenu(l, menuId));
  const { open: openCard, error: cardError } = useAllergenCard();
  const [confirming, setConfirming] = useState(false);
  if (!cards || !card || !draft) return <p className="text-soft">{t('common:loading')}</p>;

  const on = draft.dishIds;
  const ordered = [
    ...on.flatMap((id) => dishes.filter((d) => d.id === id)),
    ...dishes.filter((d) => !on.includes(d.id)),
  ];
  const move = (i: number, by: number) => {
    const next = [...on];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    setItems.mutate([next]);
  };
  const date = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso),
    );

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader title={t('admin:nav.menus')} description={t('admin:menu.intro')} />
      <CardPicker cards={cards} open={card.id} onOpen={setPicked} />
      <p className="rounded-[14px] bg-mist px-4 py-3 text-[14px] text-soft">
        {t('admin:menu.drinksNote', { count: drinkCount })}
      </p>

      <section className="rounded-[18px] bg-card p-4 shadow-card sm:p-5">
        <CardSettings
          key={card.id}
          card={card}
          known={cards.map((c) => c.id)}
          onDeleted={() => setPicked(null)}
          onCopied={setPicked}
        />
      </section>

      <section className="grid gap-3 rounded-[18px] bg-card p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold">
              {draft.published
                ? t('admin:menu.publishedVersion', {
                    version: draft.published.version,
                    date: date(draft.published.publishedAt),
                  })
                : t('admin:menu.neverPublished')}
            </p>
            <p className="text-[14px] text-soft">
              {draft.changed ? t('admin:menu.changed') : t('admin:menu.upToDate')}
            </p>
          </div>
          {can('menu.publish') ? (
            confirming ? (
              <span className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primary}
                  disabled={publish.isPending}
                  onClick={() => publish.mutate([], { onSettled: () => setConfirming(false) })}
                >
                  {t('admin:menu.confirmPublish')}
                </button>
                <button type="button" className={button} onClick={() => setConfirming(false)}>
                  {t('admin:cancel')}
                </button>
              </span>
            ) : (
              <button
                type="button"
                className={primary}
                disabled={!draft.changed || on.length === 0}
                onClick={() => setConfirming(true)}
              >
                {t('admin:menu.publish')}
              </button>
            )
          ) : (
            <p className="text-[13.5px] text-soft">{t('admin:menu.publishNotAllowed')}</p>
          )}
        </div>
        {confirming && (
          <p className="text-[14px]">{t('admin:menu.publishNote', { count: on.length })}</p>
        )}
        <SaveError error={publish.error} />
        {draft.warnings.length > 0 && (
          <div role="status" className="rounded-[12px] bg-amber/10 p-3">
            <p className="mb-1 text-[14px] font-semibold text-amber">
              {t('admin:menu.warnings', { count: draft.warnings.length })}
            </p>
            <ul className="grid gap-0.5 text-[13.5px]">
              {draft.warnings.map((w) => (
                <li key={`${w.dishId}-${w.code}-${w.name}`}>
                  {t(`admin:menu.warning.${w.code}`, {
                    dish: w.dishName,
                    name: w.name,
                    allergens: (w.allergens ?? []).map(allergenName).join(', '),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-[18px] bg-card p-4 shadow-card sm:p-5">
        <h2 className="mb-3 text-lg font-semibold">{t('admin:menu.dishes')}</h2>
        <ul className="grid gap-1.5">
          {ordered.map((d) => {
            const i = on.indexOf(d.id);
            return (
              <li
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-[10px] border border-line px-3 py-1"
              >
                <Toggle
                  label={d.name}
                  checked={i >= 0}
                  onChange={(yes) =>
                    setItems.mutate([yes ? [...on, d.id] : on.filter((id) => id !== d.id)])
                  }
                />
                {i >= 0 && (
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className={button}
                      disabled={i === 0}
                      aria-label={t('admin:moveUp', { name: d.name })}
                      onClick={() => move(i, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={button}
                      disabled={i === on.length - 1}
                      aria-label={t('admin:moveDown', { name: d.name })}
                      onClick={() => move(i, 1)}
                    >
                      ↓
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <SaveError error={setItems.error} />
      </section>

      {draft.versions.length > 0 && (
        <section className="rounded-[18px] bg-card p-4 shadow-card sm:p-5">
          <h2 className="mb-2 text-lg font-semibold">{t('admin:menu.history')}</h2>
          <ul className="grid gap-1 text-[14px]">
            {draft.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap justify-between gap-x-3">
                <span>
                  {t('admin:menu.version', { version: v.version })}
                  {v.id === draft.published?.id && ` · ${t('admin:menu.live')}`}
                </span>
                <span className="text-soft">
                  {t('admin:menu.dishCount', { count: v.dishCount })} · {date(v.publishedAt)}
                </span>
                <span className="flex w-full gap-3">
                  {(['nl', 'en'] as const).map((locale) => (
                    <button
                      key={locale}
                      type="button"
                      className="text-brand-ink underline"
                      onClick={() => void openCard(v.id, locale)}
                    >
                      {t('admin:menu.card', { language: locale.toUpperCase() })}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {cardError && (
            <p role="alert" className="mt-2 text-[13.5px] text-red">
              {t('admin:menu.cardError')}
            </p>
          )}
          <p className="mt-2 text-[13px] text-soft">{t('admin:menu.cardHint')}</p>
        </section>
      )}
    </div>
  );
}
