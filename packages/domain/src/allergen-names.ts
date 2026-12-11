/**
 * The one list of allergen names: the database seed (AllergenTranslation) and the app both read it.
 * `names` are the official names of EU Regulation 1169/2011 (Annex II), with the built-in subtypes.
 * `label` is what the app shows where that differs (shorter, or "incl. lactose"); omitted, the app
 * shows `names`. Codes must match DEFAULT_TAXONOMY and CONDITIONS (checked in allergen-names.test.ts).
 * A new subtype or language goes here only.
 */
export interface AllergenName {
  code: string;
  parent?: string;
  /** A guest condition: parent is the allergen it stands for (CONDITIONS). */
  condition?: true;
  names: AllergenNames;
  label?: AllergenNames;
}

export type AllergenNames = { en: string; nl: string };

export const ALLERGEN_NAMES: AllergenName[] = [
  {
    code: 'GLUTEN',
    names: { en: 'Cereals containing gluten', nl: 'Glutenbevattende granen' },
    label: { en: 'Gluten', nl: 'Gluten' },
  },
  { code: 'CRUSTACEANS', names: { en: 'Crustaceans', nl: 'Schaaldieren' } },
  { code: 'EGGS', names: { en: 'Eggs', nl: 'Eieren' }, label: { en: 'Eggs', nl: 'Ei' } },
  { code: 'FISH', names: { en: 'Fish', nl: 'Vis' } },
  { code: 'PEANUTS', names: { en: 'Peanuts', nl: "Pinda's" } },
  { code: 'SOYBEANS', names: { en: 'Soybeans', nl: 'Soja' }, label: { en: 'Soy', nl: 'Soja' } },
  {
    code: 'MILK',
    names: { en: 'Milk', nl: 'Melk' },
    label: { en: 'Milk (incl. lactose)', nl: 'Melk (incl. lactose)' },
  },
  { code: 'NUTS', names: { en: 'Tree nuts', nl: 'Noten' }, label: { en: 'Nuts', nl: 'Noten' } },
  { code: 'CELERY', names: { en: 'Celery', nl: 'Selderij' } },
  { code: 'MUSTARD', names: { en: 'Mustard', nl: 'Mosterd' } },
  {
    code: 'SESAME',
    names: { en: 'Sesame seeds', nl: 'Sesamzaad' },
    label: { en: 'Sesame', nl: 'Sesam' },
  },
  {
    code: 'SULPHITES',
    names: { en: 'Sulphur dioxide and sulphites', nl: 'Zwaveldioxide en sulfieten' },
    label: { en: 'Sulphites', nl: 'Sulfiet' },
  },
  { code: 'LUPIN', names: { en: 'Lupin', nl: 'Lupine' } },
  { code: 'MOLLUSCS', names: { en: 'Molluscs', nl: 'Weekdieren' } },

  { code: 'GLUTEN_WHEAT', parent: 'GLUTEN', names: { en: 'Wheat', nl: 'Tarwe' } },
  { code: 'GLUTEN_RYE', parent: 'GLUTEN', names: { en: 'Rye', nl: 'Rogge' } },
  { code: 'GLUTEN_BARLEY', parent: 'GLUTEN', names: { en: 'Barley', nl: 'Gerst' } },
  { code: 'GLUTEN_OATS', parent: 'GLUTEN', names: { en: 'Oats', nl: 'Haver' } },
  { code: 'GLUTEN_SPELT', parent: 'GLUTEN_WHEAT', names: { en: 'Spelt', nl: 'Spelt' } },
  {
    code: 'GLUTEN_KAMUT',
    parent: 'GLUTEN_WHEAT',
    names: { en: 'Khorasan wheat (kamut)', nl: 'Khorasantarwe (kamut)' },
  },
  { code: 'NUTS_ALMOND', parent: 'NUTS', names: { en: 'Almond', nl: 'Amandel' } },
  { code: 'NUTS_HAZELNUT', parent: 'NUTS', names: { en: 'Hazelnut', nl: 'Hazelnoot' } },
  { code: 'NUTS_WALNUT', parent: 'NUTS', names: { en: 'Walnut', nl: 'Walnoot' } },
  { code: 'NUTS_CASHEW', parent: 'NUTS', names: { en: 'Cashew', nl: 'Cashewnoot' } },
  { code: 'NUTS_PECAN', parent: 'NUTS', names: { en: 'Pecan', nl: 'Pecannoot' } },
  { code: 'NUTS_BRAZIL', parent: 'NUTS', names: { en: 'Brazil nut', nl: 'Paranoot' } },
  { code: 'NUTS_PISTACHIO', parent: 'NUTS', names: { en: 'Pistachio', nl: 'Pistachenoot' } },
  { code: 'NUTS_MACADAMIA', parent: 'NUTS', names: { en: 'Macadamia', nl: 'Macadamianoot' } },

  // Guest conditions: what the waiter records. Matched as the allergen they stand for.
  {
    code: 'COELIAC',
    parent: 'GLUTEN',
    condition: true,
    names: { en: 'Coeliac disease', nl: 'Coeliakie' },
  },
  {
    code: 'GLUTEN_SENSITIVITY',
    parent: 'GLUTEN',
    condition: true,
    names: { en: 'Gluten sensitivity (non-coeliac)', nl: 'Glutensensitiviteit (geen coeliakie)' },
  },
  {
    code: 'COW_MILK_ALLERGY',
    parent: 'MILK',
    condition: true,
    names: { en: "Cow's milk allergy", nl: 'Koemelkallergie' },
  },
  {
    code: 'LACTOSE_INTOLERANCE',
    parent: 'MILK',
    condition: true,
    names: { en: 'Lactose intolerance', nl: 'Lactose-intolerantie' },
  },
];
