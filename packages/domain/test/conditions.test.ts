import { describe, expect, it } from 'vitest';
import {
  ALLERGY_OPTIONS,
  CONDITIONS,
  DEFAULT_QUICK_ALLERGIES,
  DEFAULT_TAXONOMY,
  EU14,
  allergenMatches,
  assess,
  canonicalAllergen,
  isKnownAllergen,
} from '../src/index.js';
import { component, dish, equipment, simple } from './fixtures.js';

describe('conditions', () => {
  it('match as the allergen they stand for, from either side', () => {
    expect(allergenMatches('COELIAC', 'GLUTEN')).toBe(true);
    expect(allergenMatches('COELIAC', 'GLUTEN_SPELT')).toBe(true);
    expect(allergenMatches('GLUTEN_SENSITIVITY', 'GLUTEN_BARLEY')).toBe(true);
    expect(allergenMatches('LACTOSE_INTOLERANCE', 'MILK')).toBe(true);
    expect(allergenMatches('COW_MILK_ALLERGY', 'MILK')).toBe(true);
    expect(allergenMatches('MILK', 'LACTOSE_INTOLERANCE')).toBe(true);
    expect(allergenMatches('COELIAC', 'MILK')).toBe(false);
  });

  it('are never part of the recipe tree', () => {
    for (const code of Object.keys(CONDITIONS)) expect(DEFAULT_TAXONOMY[code]).toBeUndefined();
  });

  it('a wheat allergy also reacts to spelt and khorasan wheat, not to rye', () => {
    expect(allergenMatches('GLUTEN_WHEAT', 'GLUTEN_SPELT')).toBe(true);
    expect(allergenMatches('GLUTEN_WHEAT', 'GLUTEN_KAMUT')).toBe(true);
    expect(allergenMatches('GLUTEN_WHEAT', 'GLUTEN_RYE')).toBe(false);
    // A spelt allergy still matches plain "wheat" and "gluten", which may be spelt.
    expect(allergenMatches('GLUTEN_SPELT', 'GLUTEN_WHEAT')).toBe(true);
    expect(allergenMatches('GLUTEN_SPELT', 'GLUTEN')).toBe(true);
  });

  const bread = () =>
    dish('Bread with butter', [
      simple('Bread', { contains: ['GLUTEN_WHEAT'] }),
      simple('Butter', { contains: ['MILK'] }, { omittable: true, suitableForSevere: true }),
    ]);

  it('coeliac disease blocks a wheat bread', () => {
    expect(assess({ dish: bread(), guest: [{ allergen: 'COELIAC' }] }).outcome).toBe(
      'DO_NOT_SERVE',
    );
  });

  it('a lactose intolerance leaves the butter off, and keeps its own name on the result', () => {
    const a = assess({
      dish: dish('Fries', [
        simple('Fries', {}, { preparedWith: [equipment('Fryer', ['MILK'])] }),
        simple('Butter', { contains: ['MILK'] }, { omittable: true }),
      ]),
      guest: [{ allergen: 'LACTOSE_INTOLERANCE', severity: 'INTOLERANCE' }],
    });
    expect(a.modifications).toMatchObject([{ componentName: 'Butter', action: 'OMIT' }]);
    // Traces from the fryer are only a note for an intolerance, not a block.
    expect(a.outcome).toBe('ADAPTABLE');
    expect(a.reasons.map((r) => r.code)).toContain('TRACES_NOTE');
    expect(a.perAllergy[0]?.allergen).toBe('LACTOSE_INTOLERANCE');
  });

  it('a code the engine does not know is checked by hand, never read as safe', () => {
    const a = assess({
      dish: dish('Salad', [component('Leaves')]),
      guest: [{ allergen: 'KIWI', severity: 'SEVERE' }],
    });
    expect(a.outcome).toBe('UNKNOWN');
    expect(a.manualChecks).toEqual([{ kind: 'CUSTOM', label: 'KIWI', severity: 'SEVERE' }]);
  });
});

describe('the built-in allergy list', () => {
  it('only names codes the engine can match, once each', () => {
    const keys = ALLERGY_OPTIONS.map((o) => o.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const o of ALLERGY_OPTIONS)
      if (o.allergen) expect(isKnownAllergen(o.allergen), o.key).toBe(true);
  });

  it('has every EU allergen or a condition for it, and the quick picks come from it', () => {
    const matched = ALLERGY_OPTIONS.flatMap((o) =>
      o.allergen ? [canonicalAllergen(o.allergen)] : [],
    );
    for (const code of EU14)
      if (code !== 'GLUTEN' && code !== 'MILK') expect(matched).toContain(code);
    expect(matched).toContain('GLUTEN');
    expect(matched).toContain('MILK');
    for (const k of DEFAULT_QUICK_ALLERGIES) expect(ALLERGY_OPTIONS.map((o) => o.key)).toContain(k);
  });
});
