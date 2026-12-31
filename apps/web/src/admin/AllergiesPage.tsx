import type { AllergyOptions, OwnAllergyOption } from '@plateguard/contracts';
import { DEFAULT_QUICK_ALLERGIES, DEFAULT_TAXONOMY, ownOptionKey } from '@plateguard/domain';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ALLERGEN_NAMES, allergyChoices, shortName, type OptionGroup } from '../allergens';
import { PageHeader } from '../shell/TabsLayout';
import { useAdmin, useAdminSave } from './hooks';
import { button, Field, input, primary, primarySoft, SaveError, Toggle } from './ui';

const MAX_QUICK = 16;

/** The recipe allergens, each subtype right under its parent. */
const TREE: { code: string; depth: number }[] = (function walk(
  parent: string | null,
  depth: number,
) {
  return Object.keys(DEFAULT_TAXONOMY)
    .filter((c) => DEFAULT_TAXONOMY[c] === parent)
    .flatMap((code): { code: string; depth: number }[] => [
      { code, depth },
      ...walk(code, depth + 1),
    ]);
})(null, 0);
const GROUPS: OptionGroup[] = ['recipes', 'own', 'byHand'];

/**
 * Beheer > Allergieën: what the waiters pick from. Every restaurant has the built-in list. The owner
 * chooses the quick picks and adds the restaurant's own allergies to the dropdown.
 */
export function AllergiesPage() {
  const { t } = useTranslation();
  const stored = useAdmin('allergyOptions').data;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <PageHeader title={t('admin:nav.allergies')} description={t('admin:allergies.intro')} />
      {stored ? (
        <AllergiesForm stored={stored} />
      ) : (
        <p className="text-soft">{t('common:loading')}</p>
      )}
    </div>
  );
}

function AllergiesForm({ stored }: { stored: AllergyOptions }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  const [quick, setQuick] = useState<string[]>(stored.quick ?? [...DEFAULT_QUICK_ALLERGIES]);
  const [own, setOwn] = useState<OwnAllergyOption[]>(stored.own);
  const [saved, setSaved] = useState(false);
  const save = useAdminSave((c, l, body: AllergyOptions) => c.saveAllergyOptions(l, body));

  const choices = allergyChoices({ quick, own }, lang);
  const nameOf = (key: string) => choices.find((c) => c.key === key)?.name ?? key;
  const toggle = (key: string, on: boolean) => {
    setSaved(false);
    setQuick(on ? [...quick, key] : quick.filter((k) => k !== key));
  };
  const remove = (id: string) => {
    setSaved(false);
    setOwn(own.filter((o) => o.id !== id));
    setQuick(quick.filter((k) => k !== ownOptionKey(id)));
  };
  const submit = () =>
    save.mutate([{ quick, own }], {
      onSuccess: (r) => {
        setQuick(r.quick ?? [...DEFAULT_QUICK_ALLERGIES]);
        setOwn(r.own);
        setSaved(true);
      },
    });

  return (
    <>
      <section
        className="grid gap-3 rounded-[16px] bg-card p-4 shadow-card"
        aria-labelledby="quick-title"
      >
        <div>
          <h2 id="quick-title" className="text-[17px] font-semibold">
            {t('admin:allergies.quickTitle')}
          </h2>
          <p className="text-sm text-soft">{t('admin:allergies.quickIntro', { max: MAX_QUICK })}</p>
        </div>
        <ul aria-label={t('admin:allergies.preview')} className="flex flex-wrap gap-1.5">
          {quick.map((k) => (
            <li key={k} className="rounded-[6px] bg-mist px-3 py-1.5 text-sm font-medium">
              + {shortName(nameOf(k))}
            </li>
          ))}
          {quick.length === 0 && (
            <li className="text-sm text-soft">{t('admin:allergies.noQuick')}</li>
          )}
        </ul>
        {GROUPS.map((group) => {
          const inGroup = choices
            .filter((c) => c.group === group)
            .sort((a, b) => a.name.localeCompare(b.name, lang));
          if (inGroup.length === 0) return null;
          return (
            <fieldset key={group} className="grid gap-1">
              <legend className="mb-1 text-sm font-semibold text-soft">
                {t(`tables:optionGroup.${group}`)}
              </legend>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {inGroup.map((c) => {
                  const on = quick.includes(c.key);
                  return (
                    <Toggle
                      key={c.key}
                      label={c.name}
                      checked={on}
                      disabled={!on && quick.length >= MAX_QUICK}
                      onChange={(v) => toggle(c.key, v)}
                    />
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </section>

      <section
        className="grid gap-3 rounded-[16px] bg-card p-4 shadow-card"
        aria-labelledby="own-title"
      >
        <div>
          <h2 id="own-title" className="text-[17px] font-semibold">
            {t('admin:allergies.ownTitle')}
          </h2>
          <p className="text-sm text-soft">{t('admin:allergies.ownIntro')}</p>
        </div>
        {own.length > 0 && (
          <ul className="grid gap-2">
            {own.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-b-0"
              >
                <span>
                  <b className="font-semibold">{o.name}</b>
                  <span className="block text-sm text-soft">
                    {o.allergen
                      ? t('admin:allergies.matchedAs', {
                          allergen: ALLERGEN_NAMES[o.allergen]?.[lang] ?? o.allergen,
                        })
                      : t('admin:allergies.byHand')}
                  </span>
                </span>
                <button
                  type="button"
                  className={button}
                  onClick={() => remove(o.id)}
                  aria-label={t('admin:allergies.remove', { name: o.name })}
                >
                  {t('admin:remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
        <AddOwn
          taken={choices.map((c) => c.name.toLowerCase())}
          onAdd={(o) => {
            setSaved(false);
            setOwn([...own, o]);
          }}
        />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={primary} disabled={save.isPending} onClick={submit}>
          {t('admin:save')}
        </button>
        {saved && (
          <span role="status" className="text-sm text-soft">
            {t('admin:allergies.saved')}
          </span>
        )}
        <SaveError error={save.error} />
      </div>
    </>
  );
}

/** A new allergy for the dropdown: a name, and what the kitchen must avoid, if the recipes know it. */
function AddOwn({ taken, onAdd }: { taken: string[]; onAdd: (o: OwnAllergyOption) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  const [name, setName] = useState('');
  const [allergen, setAllergen] = useState('');
  const trimmed = name.trim();
  const duplicate = taken.includes(trimmed.toLowerCase());
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || duplicate) return;
    onAdd({ id: crypto.randomUUID(), name: trimmed, allergen: allergen || null });
    setName('');
    setAllergen('');
  };
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-[10px] border border-line p-3">
      <Field
        label={t('admin:allergies.name')}
        hint={duplicate ? t('admin:allergies.duplicate') : t('admin:allergies.nameHint')}
      >
        <input
          className={input}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={t('admin:allergies.avoid')} hint={t('admin:allergies.avoidHint')}>
        <select className={input} value={allergen} onChange={(e) => setAllergen(e.target.value)}>
          <option value="">{t('admin:allergies.byHand')}</option>
          {TREE.map(({ code, depth }) => (
            <option key={code} value={code}>
              {'\u00a0\u00a0\u00a0'.repeat(depth)}
              {ALLERGEN_NAMES[code]?.[lang] ?? code}
            </option>
          ))}
        </select>
      </Field>
      <div>
        <button type="submit" className={primarySoft} disabled={!trimmed || duplicate}>
          + {t('admin:allergies.add')}
        </button>
      </div>
    </form>
  );
}
