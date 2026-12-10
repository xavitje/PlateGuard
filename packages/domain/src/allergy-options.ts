import type { AllergenCode } from './allergens.js';
import type { Severity } from './types.js';

/**
 * The allergy list every restaurant has, as the waiter picks from it. Names live in the app.
 *
 * - With `allergen`: matched against the recipes as that code (an allergen, a subtype or a condition).
 * - Without: not something recipes are labelled with (EU 1169/2011 lists 14 allergens), so it is
 *   recorded as the waiter's own words and the kitchen checks the plate by hand. Fail-safe.
 *
 * `severity` is the suggestion when the waiter adds it; the waiter can change it per guest.
 * Allergies start as SEVERE, as before. Only an intolerance starts as INTOLERANCE: it does not
 * involve the immune system, so traces are a note, not a block.
 */
export interface BuiltinAllergyOption {
  key: string;
  allergen?: AllergenCode;
  severity: Severity;
}

const allergen = (code: AllergenCode, severity: Severity = 'SEVERE'): BuiltinAllergyOption => ({
  key: code,
  allergen: code,
  severity,
});
const byHand = (key: string): BuiltinAllergyOption => ({ key, severity: 'SEVERE' });

export const ALLERGY_OPTIONS: readonly BuiltinAllergyOption[] = [
  // Gluten: three different conditions, one allergen in the recipes.
  allergen('COELIAC'),
  allergen('GLUTEN_SENSITIVITY', 'INTOLERANCE'),
  allergen('GLUTEN_WHEAT'),
  // Milk: an allergy to the protein, or an intolerance to the sugar.
  allergen('COW_MILK_ALLERGY'),
  allergen('LACTOSE_INTOLERANCE', 'INTOLERANCE'),
  allergen('EGGS'),
  allergen('PEANUTS'),
  allergen('NUTS'),
  allergen('NUTS_HAZELNUT'),
  allergen('NUTS_WALNUT'),
  allergen('NUTS_ALMOND'),
  allergen('NUTS_CASHEW'),
  allergen('NUTS_PISTACHIO'),
  allergen('NUTS_PECAN'),
  allergen('NUTS_BRAZIL'),
  allergen('NUTS_MACADAMIA'),
  allergen('FISH'),
  allergen('CRUSTACEANS'),
  allergen('MOLLUSCS'),
  allergen('SOYBEANS'),
  allergen('CELERY'),
  allergen('MUSTARD'),
  allergen('SESAME'),
  allergen('LUPIN'),
  // Officially an intolerance, but it can set off a severe asthma attack: stays SEVERE.
  allergen('SULPHITES'),
  // Common in the Netherlands, often through birch or grass pollen, but not labelled on recipes.
  byHand('HAND_APPLE'),
  byHand('HAND_STONE_FRUIT'),
  byHand('HAND_KIWI'),
  byHand('HAND_CARROT'),
  byHand('HAND_TOMATO'),
  byHand('HAND_LEGUMES'),
  byHand('HAND_BUCKWHEAT'),
  byHand('HAND_POPPY_SEED'),
  byHand('HAND_SUNFLOWER_SEED'),
  byHand('HAND_RED_MEAT'),
];

/**
 * The quick picks until the owner chooses: what NL guests most often have, by the sources in
 * docs/allergenen-onderbouwing.md. The rest is one tap away in the dropdown.
 */
export const DEFAULT_QUICK_ALLERGIES: readonly string[] = [
  'COELIAC',
  'LACTOSE_INTOLERANCE',
  'COW_MILK_ALLERGY',
  'PEANUTS',
  'NUTS',
  'EGGS',
  'CRUSTACEANS',
  'FISH',
];

/** Key of an option the restaurant added itself. */
export const ownOptionKey = (id: string) => `own:${id}`;
