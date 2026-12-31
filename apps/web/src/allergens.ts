import type { AllergyOptions } from '@plateguard/contracts';
import {
  ALLERGEN_NAMES as DOMAIN_ALLERGEN_NAMES,
  ALLERGY_OPTIONS,
  DEFAULT_QUICK_ALLERGIES,
  ownOptionKey,
  type AllergenNames,
  type GuestAllergy,
} from '@plateguard/domain';

type Names = AllergenNames;
type Lang = keyof Names;

/**
 * What recipes contain: the EU allergens (Regulation 1169/2011) and their subtypes, as on the
 * allergen card and in the recipe screens. From the one list in @plateguard/domain, which also seeds
 * the database: the app label where it has one, otherwise the official name.
 */
export const ALLERGEN_NAMES: Record<string, Names> = Object.fromEntries(
  DOMAIN_ALLERGEN_NAMES.filter((a) => !a.condition).map((a) => [a.code, a.label ?? a.names]),
);

/**
 * What a guest has, as the waiter picks it and the kitchen reads it: the condition, not the
 * ingredient. "Melk" is either a cow's milk allergy or a lactose intolerance; "gluten" is coeliac
 * disease, a gluten sensitivity or a wheat allergy. Keys are ALLERGY_OPTIONS keys.
 * Options checked by hand are named by the food itself: that name is what the kitchen searches for.
 */
export const ALLERGY_NAMES: Record<string, Names> = {
  // The conditions (coeliac disease, lactose intolerance...) by their names in the one list.
  ...Object.fromEntries(
    DOMAIN_ALLERGEN_NAMES.filter((a) => a.condition).map((a) => [a.code, a.label ?? a.names]),
  ),
  GLUTEN_WHEAT: { en: 'Wheat allergy', nl: 'Tarweallergie' },
  EGGS: { en: 'Egg allergy', nl: 'Ei-allergie' },
  PEANUTS: { en: 'Peanut allergy', nl: 'Pinda-allergie' },
  NUTS: { en: 'Tree nut allergy (all nuts)', nl: 'Notenallergie (alle noten)' },
  NUTS_HAZELNUT: { en: 'Hazelnut allergy', nl: 'Hazelnootallergie' },
  NUTS_WALNUT: { en: 'Walnut allergy', nl: 'Walnootallergie' },
  NUTS_ALMOND: { en: 'Almond allergy', nl: 'Amandelallergie' },
  NUTS_CASHEW: { en: 'Cashew allergy', nl: 'Cashewnootallergie' },
  NUTS_PISTACHIO: { en: 'Pistachio allergy', nl: 'Pistachenootallergie' },
  NUTS_PECAN: { en: 'Pecan allergy', nl: 'Pecannootallergie' },
  NUTS_BRAZIL: { en: 'Brazil nut allergy', nl: 'Paranootallergie' },
  NUTS_MACADAMIA: { en: 'Macadamia allergy', nl: 'Macadamianootallergie' },
  FISH: { en: 'Fish allergy', nl: 'Visallergie' },
  CRUSTACEANS: {
    en: 'Crustacean allergy (shrimp, crab, lobster)',
    nl: 'Schaaldierenallergie (garnaal, krab, kreeft)',
  },
  MOLLUSCS: {
    en: 'Mollusc allergy (mussel, oyster, squid)',
    nl: 'Weekdierenallergie (mossel, oester, inktvis)',
  },
  SOYBEANS: { en: 'Soy allergy', nl: 'Soja-allergie' },
  CELERY: { en: 'Celery allergy', nl: 'Selderij-allergie' },
  MUSTARD: { en: 'Mustard allergy', nl: 'Mosterdallergie' },
  SESAME: { en: 'Sesame allergy', nl: 'Sesamallergie' },
  LUPIN: { en: 'Lupin allergy', nl: 'Lupine-allergie' },
  SULPHITES: { en: 'Sulphite sensitivity', nl: 'Sulfietovergevoeligheid' },
  // Earlier records kept these plain codes: the kind is unknown, so the kitchen treats them strictly.
  GLUTEN: { en: 'Gluten (kind unknown)', nl: 'Gluten (soort onbekend)' },
  MILK: { en: 'Milk (kind unknown)', nl: 'Melk (soort onbekend)' },
  HAND_APPLE: { en: 'Apple', nl: 'Appel' },
  HAND_STONE_FRUIT: {
    en: 'Stone fruit (peach, cherry, plum, apricot)',
    nl: 'Steenfruit (perzik, kers, pruim, abrikoos)',
  },
  HAND_KIWI: { en: 'Kiwi', nl: 'Kiwi' },
  HAND_CARROT: { en: 'Carrot', nl: 'Wortel' },
  HAND_TOMATO: { en: 'Tomato', nl: 'Tomaat' },
  HAND_LEGUMES: {
    en: 'Legumes (pea, lentils, chickpeas)',
    nl: 'Peulvruchten (erwt, linzen, kikkererwten)',
  },
  HAND_BUCKWHEAT: { en: 'Buckwheat', nl: 'Boekweit' },
  HAND_POPPY_SEED: { en: 'Poppy seed', nl: 'Maanzaad' },
  HAND_SUNFLOWER_SEED: { en: 'Sunflower seeds', nl: 'Zonnebloempitten' },
  HAND_RED_MEAT: { en: 'Red meat (alpha-gal)', nl: 'Rood vlees (alfa-gal)' },
};

/** A guest's allergy code as the waiter and the kitchen read it. */
export function guestAllergenName(code: string, lang: Lang): string {
  return ALLERGY_NAMES[code]?.[lang] ?? ALLERGEN_NAMES[code]?.[lang] ?? code;
}

export type OptionGroup = 'recipes' | 'own' | 'byHand';

/** One entry in the waiter's list: what is recorded when it is picked. */
export interface AllergyChoice {
  key: string;
  name: string;
  group: OptionGroup;
  allergy: GuestAllergy;
}

/** Every option at this location: the built-in list for every restaurant, then its own. */
export function allergyChoices(options: AllergyOptions | undefined, lang: Lang): AllergyChoice[] {
  const builtin = ALLERGY_OPTIONS.map((o): AllergyChoice => {
    const name = guestAllergenName(o.key, lang);
    return o.allergen
      ? {
          key: o.key,
          name,
          group: 'recipes',
          allergy: { allergen: o.allergen, severity: o.severity },
        }
      : { key: o.key, name, group: 'byHand', allergy: { custom: name, severity: o.severity } };
  });
  const own = (options?.own ?? []).map((o): AllergyChoice => ({
    key: ownOptionKey(o.id),
    name: o.name,
    group: 'own',
    // Not linked to an allergen: the restaurant's own words, checked by hand.
    allergy: o.allergen
      ? { allergen: o.allergen, severity: 'SEVERE' }
      : { custom: o.name, severity: 'SEVERE' },
  }));
  return [...builtin, ...own];
}

/** The quick picks, in the owner's order; the defaults until the owner chooses. */
export function quickChoices(options: AllergyOptions | undefined, lang: Lang): AllergyChoice[] {
  const all = allergyChoices(options, lang);
  return (options?.quick ?? DEFAULT_QUICK_ALLERGIES).flatMap((k) => {
    const c = all.find((o) => o.key === k);
    return c ? [c] : [];
  });
}

/** For a button: the name without its explanation in brackets, which the list shows in full. */
export const shortName = (name: string) => name.replace(/\s*\([^)]*\)$/, '');

/** One allergy of a guest by name: a condition, one of the restaurant's ingredients or free text. */
export const guestAllergyName = (a: GuestAllergy, lang: Lang) =>
  a.custom ?? a.ingredient?.name ?? guestAllergenName(a.allergen ?? '', lang);
