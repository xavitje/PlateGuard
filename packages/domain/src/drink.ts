import type { AllergenCode } from './allergens.js';
import { assess } from './engine.js';
import type { Assessment, GuestAllergy, ResolvedDish } from './types.js';

/** A drink as the till knows it: its allergens are set on the drink itself, not by a recipe. */
export interface DrinkAllergens {
  id: string;
  name: string;
  contains: AllergenCode[];
  mayContain: AllergenCode[];
  /** The owner checked the label. Unchecked is UNKNOWN for an allergy guest, like an ingredient. */
  checked: boolean;
}

/** The drink as a dish of one part, so the engine judges it like any plate. */
export function drinkDish(d: DrinkAllergens): ResolvedDish {
  return {
    kind: 'dish',
    id: d.id,
    name: d.name,
    components: [
      {
        id: d.id,
        name: d.name,
        omittable: false,
        premixed: true,
        suitableForSevere: false,
        preparedWith: [],
        ingredients: [
          {
            id: d.id,
            name: d.name,
            contains: d.contains,
            mayContain: d.mayContain,
            verified: d.checked,
          },
        ],
        components: [],
        substitutions: [],
      },
    ],
  };
}

/**
 * A drink judged against a guest. A drink has no ingredient list, so an allergy to an ingredient
 * (ginger, tomato) cannot be matched: it becomes a check by hand instead of a silent CLEAR.
 */
export function assessDrink(d: DrinkAllergens, guest: GuestAllergy[]): Assessment {
  return assess({
    dish: drinkDish(d),
    guest: guest.map((g) =>
      g.ingredient
        ? { custom: g.ingredient.name, ...(g.severity ? { severity: g.severity } : {}) }
        : g,
    ),
  });
}
