import { describe, expect, it } from 'vitest';
import { ALLERGEN_NAMES, CONDITIONS, DEFAULT_TAXONOMY } from '../src/index.js';

describe('allergen names', () => {
  it('matches the engine taxonomy exactly', () => {
    const seeded = Object.fromEntries(
      ALLERGEN_NAMES.filter((a) => !a.condition).map((a) => [a.code, a.parent ?? null]),
    );
    expect(seeded).toEqual({ ...DEFAULT_TAXONOMY });
  });

  it('has every guest condition, pointing at the allergen the engine matches it as', () => {
    const seeded = Object.fromEntries(
      ALLERGEN_NAMES.filter((a) => a.condition).map((a) => [a.code, a.parent]),
    );
    expect(seeded).toEqual({ ...CONDITIONS });
  });

  it('has an English and a Dutch name for every allergen, and for every app label', () => {
    for (const a of ALLERGEN_NAMES) {
      for (const n of [a.names, a.label ?? a.names]) {
        expect(n.en, a.code).toBeTruthy();
        expect(n.nl, a.code).toBeTruthy();
      }
    }
  });

  it('has each code once', () => {
    const codes = ALLERGEN_NAMES.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
