import { describe, expect, it } from 'vitest';
import { assessDrink, type DrinkAllergens } from '../src/index.js';

const beer: DrinkAllergens = {
  id: 'beer',
  name: 'Pils',
  contains: ['GLUTEN_BARLEY'],
  mayContain: [],
  checked: true,
};
const gfBeer: DrinkAllergens = { ...beer, id: 'gf', name: 'Glutenvrij bier', contains: [] };

describe('assessDrink', () => {
  it('a beer is not served to a coeliac guest, a checked gluten-free beer is', () => {
    expect(assessDrink(beer, [{ allergen: 'GLUTEN' }]).outcome).toBe('DO_NOT_SERVE');
    expect(assessDrink(gfBeer, [{ allergen: 'GLUTEN' }]).outcome).toBe('CLEAR');
  });

  it('a drink nobody checked is unknown for an allergy guest', () => {
    expect(assessDrink({ ...gfBeer, checked: false }, [{ allergen: 'GLUTEN' }]).outcome).toBe(
      'UNKNOWN',
    );
  });

  it('an ingredient allergy cannot be matched on a drink: checked by hand', () => {
    const a = assessDrink(gfBeer, [{ ingredient: { id: 'i-ginger', name: 'Gember' } }]);
    expect(a.outcome).toBe('UNKNOWN');
  });
});
