import { describe, expect, it } from 'vitest';
import { assess, inputHash, type Component } from '../src/index.js';
import { component, dish, equipment, ingredient } from './fixtures.js';

/** A couscous salad: couscous with gluten, tomato and feta. Gluten-free couscous is in stock. */
function salad(
  opts: {
    severe?: boolean;
    verified?: boolean;
    premixed?: boolean;
    extra?: Partial<Component>;
  } = {},
) {
  const couscous = ingredient('Couscous', { contains: ['GLUTEN_WHEAT'] });
  const gf = ingredient('Gluten-free couscous', { verified: opts.verified ?? true });
  const part = component('Salad', {
    premixed: opts.premixed ?? false,
    ingredients: [couscous, ingredient('Tomato'), ingredient('Feta', { contains: ['MILK'] })],
    ingredientSwaps: [
      { ingredientId: couscous.id, replacement: gf, suitableForSevere: opts.severe ?? false },
    ],
    ...opts.extra,
  });
  return { d: dish('Couscous salad', [part]), couscous, gf, part };
}

describe('ingredient alternatives', () => {
  it('swaps only the ingredient, and the ticket says couscous → gluten-free couscous', () => {
    const { d, couscous, gf, part } = salad();
    const a = assess({ dish: d, guest: [{ allergen: 'GLUTEN', severity: 'ALLERGY' }] });
    expect(a.outcome).toBe('ADAPTABLE');
    expect(a.modifications).toEqual([
      expect.objectContaining({
        componentId: part.id,
        componentName: 'Couscous',
        action: 'SUBSTITUTE',
        ingredientId: couscous.id,
        substitute: { id: gf.id, name: 'Gluten-free couscous' },
      }),
    ]);
  });

  it('SEVERE: only when the alternative is prepared separately', () => {
    expect(assess({ dish: salad().d, guest: [{ allergen: 'GLUTEN' }] }).outcome).toBe(
      'DO_NOT_SERVE',
    );
    expect(
      assess({ dish: salad({ severe: true }).d, guest: [{ allergen: 'GLUTEN' }] }).outcome,
    ).toBe('ADAPTABLE');
  });

  it('an unverified alternative is not offered', () => {
    const a = assess({
      dish: salad({ verified: false }).d,
      guest: [{ allergen: 'GLUTEN', severity: 'ALLERGY' }],
    });
    expect(a.outcome).toBe('DO_NOT_SERVE');
  });

  it('a premixed component is not swapped', () => {
    const a = assess({
      dish: salad({ premixed: true }).d,
      guest: [{ allergen: 'GLUTEN', severity: 'ALLERGY' }],
    });
    expect(a.outcome).toBe('DO_NOT_SERVE');
  });

  it('every hit ingredient needs an alternative: gluten and milk with only a couscous swap fails', () => {
    const a = assess({
      dish: salad().d,
      guest: [
        { allergen: 'GLUTEN', severity: 'ALLERGY' },
        { allergen: 'MILK', severity: 'ALLERGY' },
      ],
    });
    expect(a.outcome).toBe('DO_NOT_SERVE');
  });

  it('shared equipment with the allergen still blocks a SEVERE guest', () => {
    const { d } = salad({
      severe: true,
      extra: { preparedWith: [equipment('Board', ['GLUTEN_WHEAT'])] },
    });
    expect(assess({ dish: d, guest: [{ allergen: 'GLUTEN' }] }).outcome).toBe('DO_NOT_SERVE');
  });

  it('works for an ingredient allergy to couscous itself', () => {
    const { d, couscous } = salad();
    const a = assess({
      dish: d,
      guest: [{ ingredient: { id: couscous.id, name: 'Couscous' }, severity: 'ALLERGY' }],
    });
    expect(a.outcome).toBe('ADAPTABLE');
    expect(a.modifications[0]?.ingredientId).toBe(couscous.id);
  });

  it('a guest without the allergen gets the usual couscous', () => {
    const a = assess({ dish: salad().d, guest: [{ allergen: 'EGGS', severity: 'ALLERGY' }] });
    expect(a.outcome).toBe('CLEAR');
    expect(a.modifications).toEqual([]);
  });

  it('a component without alternatives hashes as before', () => {
    const plain = dish('Bread', [
      component('Bread', { ingredients: [ingredient('Flour', { id: 'f' })], id: 'b' }),
    ]);
    const withEmpty = JSON.parse(JSON.stringify(plain));
    expect(inputHash({ dish: plain })).toBe(inputHash({ dish: withEmpty }));
  });
});
