/**
 * Allergen codes are language neutral. This module knows the codes and the subtype tree; their names
 * are in allergen-names.ts, seeded into the database per locale (AllergenTranslation).
 */

export const EU14 = [
  'GLUTEN',
  'CRUSTACEANS',
  'EGGS',
  'FISH',
  'PEANUTS',
  'SOYBEANS',
  'MILK',
  'NUTS',
  'CELERY',
  'MUSTARD',
  'SESAME',
  'SULPHITES',
  'LUPIN',
  'MOLLUSCS',
] as const;

export type Eu14Code = (typeof EU14)[number];

/** Built-in subtypes. An organization can add its own allergens and subtypes. */
export const EU14_SUBTYPES = {
  GLUTEN_WHEAT: 'GLUTEN',
  GLUTEN_RYE: 'GLUTEN',
  GLUTEN_BARLEY: 'GLUTEN',
  GLUTEN_OATS: 'GLUTEN',
  // EU 1169/2011 Annex II: "wheat (such as spelt and khorasan wheat)". A wheat allergy reacts to both.
  GLUTEN_SPELT: 'GLUTEN_WHEAT',
  GLUTEN_KAMUT: 'GLUTEN_WHEAT',
  NUTS_ALMOND: 'NUTS',
  NUTS_HAZELNUT: 'NUTS',
  NUTS_WALNUT: 'NUTS',
  NUTS_CASHEW: 'NUTS',
  NUTS_PECAN: 'NUTS',
  NUTS_BRAZIL: 'NUTS',
  NUTS_PISTACHIO: 'NUTS',
  NUTS_MACADAMIA: 'NUTS',
} as const satisfies Record<string, Eu14Code | 'GLUTEN_WHEAT'>;

/**
 * What a guest has, as opposed to what a recipe contains. Recipes are labelled with the EU allergens
 * ("cereals containing gluten", "milk including lactose"), as the law requires. A guest has coeliac
 * disease, or a lactose intolerance: the waiter records that, and the engine matches it exactly as
 * the allergen it stands for. The severity is what tells the kitchen how strict to be.
 */
export const CONDITIONS = {
  COELIAC: 'GLUTEN',
  GLUTEN_SENSITIVITY: 'GLUTEN',
  COW_MILK_ALLERGY: 'MILK',
  LACTOSE_INTOLERANCE: 'MILK',
} as const satisfies Record<string, Eu14Code>;

export type ConditionCode = keyof typeof CONDITIONS;

/** The allergen a code is matched as: a condition becomes its allergen, anything else stays. */
export function canonicalAllergen(code: AllergenCode): AllergenCode {
  return Object.hasOwn(CONDITIONS, code) ? CONDITIONS[code as ConditionCode] : code;
}

/** Codes the engine knows how to match: allergens, subtypes and conditions. */
export function isKnownAllergen(
  code: AllergenCode,
  taxonomy: AllergenTaxonomy = DEFAULT_TAXONOMY,
): boolean {
  return Object.hasOwn(taxonomy, code) || Object.hasOwn(CONDITIONS, code);
}

/** Any allergen code: EU-14, a subtype, or an organization's own code. */
export type AllergenCode = string;

/**
 * The allergen tree as child -> parent. Codes without a parent are roots.
 * Pass an extended taxonomy to include an organization's own allergens.
 */
export type AllergenTaxonomy = Readonly<Record<AllergenCode, AllergenCode | null>>;

export const DEFAULT_TAXONOMY: AllergenTaxonomy = Object.freeze({
  ...Object.fromEntries(EU14.map((code) => [code, null])),
  ...EU14_SUBTYPES,
});

export function ancestorsOf(code: AllergenCode, taxonomy: AllergenTaxonomy): AllergenCode[] {
  const out: AllergenCode[] = [];
  const seen = new Set<AllergenCode>([code]);
  let parent = taxonomy[code] ?? null;
  while (parent !== null && !seen.has(parent)) {
    out.push(parent);
    seen.add(parent);
    parent = taxonomy[parent] ?? null;
  }
  return out;
}

/**
 * Does an ingredient labelled `ingredientCode` matter to a guest who reacts to `guestCode`?
 *
 * - Same code: yes.
 * - Ingredient is a subtype of the guest's allergen (hazelnut for a nut allergy): yes.
 * - Ingredient is a broader code than the guest's (plain "nuts" for a hazelnut allergy):
 *   yes, because "nuts" may well be hazelnut. Fail-safe.
 * - Siblings (almond for a hazelnut allergy): no.
 * - A condition counts as its allergen: coeliac disease and wheat both match gluten.
 */
export function allergenMatches(
  guestAllergen: AllergenCode,
  ingredientAllergen: AllergenCode,
  taxonomy: AllergenTaxonomy = DEFAULT_TAXONOMY,
): boolean {
  // Coeliac disease is matched as gluten, a lactose intolerance as milk.
  const guestCode = canonicalAllergen(guestAllergen);
  const ingredientCode = canonicalAllergen(ingredientAllergen);
  if (guestCode === ingredientCode) return true;
  if (ancestorsOf(ingredientCode, taxonomy).includes(guestCode)) return true;
  if (ancestorsOf(guestCode, taxonomy).includes(ingredientCode)) return true;
  return false;
}
