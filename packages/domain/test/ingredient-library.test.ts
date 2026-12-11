import { describe, expect, it } from 'vitest';
import {
  cleanIngredientName,
  lookupIngredient,
  missingAllergens,
  seasoningMix,
  vagueIngredient,
} from '../src/index.js';

const contains = (name: string) => lookupIngredient(name).contains;

describe('lookupIngredient', () => {
  it.each([
    ['couscous', ['GLUTEN_WHEAT']],
    ['Volkoren couscous', ['GLUTEN_WHEAT']],
    ['bulgur', ['GLUTEN_WHEAT']],
    ['Sojasaus', ['GLUTEN_WHEAT', 'SOYBEANS']],
    ['Worcestershire sauce', ['FISH', 'GLUTEN_BARLEY']],
    ['pesto', ['MILK']],
    ['tarwebloem', ['GLUTEN_WHEAT']],
    ['roomboter', ['MILK']],
    ['geitenkaas', ['MILK']],
    ['pindakaas', ['PEANUTS']],
    ["pinda's", ['PEANUTS']],
    ['havermout', ['GLUTEN_OATS']],
    ['Speltbrood', ['GLUTEN_SPELT']],
    ['tahini', ['SESAME']],
    ['garnalen', ['CRUSTACEANS']],
    ['Mosselen', ['MOLLUSCS']],
    ['kalfsfond', ['CELERY']],
    ['Dijon mosterd', ['MUSTARD']],
    ['witte wijn', ['SULPHITES']],
    ['mayonaise', ['EGGS', 'MUSTARD']],
    ['Crème fraîche', ['MILK']],
    ['kip in sojasaus met sesam', ['GLUTEN_WHEAT', 'SESAME', 'SOYBEANS']],
  ])('%s', (name, expected) => {
    expect(contains(name)).toEqual(expected);
  });

  it('lets a longer name beat a shorter one inside it', () => {
    expect(contains('kokosmelk')).toEqual([]);
    expect(contains('bloemkool')).toEqual([]);
    expect(contains('cacaoboter')).toEqual([]);
    expect(contains('havermelk')).toEqual(['GLUTEN_OATS']);
    expect(contains('amandelmelk')).toEqual(['NUTS_ALMOND']);
    expect(contains('nootmuskaat')).toEqual([]);
    expect(contains('oesterzwammen')).toEqual([]);
    expect(contains('rundertong')).toEqual([]);
    expect(contains('krabbetjes')).toEqual([]);
  });

  it('drops only the allergen a free-from name rules out', () => {
    expect(contains('glutenvrije couscous')).toEqual([]);
    expect(contains('GV pasta')).toEqual([]);
    expect(contains('glutenvrije sojasaus')).toEqual(['SOYBEANS']);
    // Lactose-free milk is still milk.
    expect(contains('lactosevrije melk')).toEqual(['MILK']);
    expect(contains('vegan mayonaise')).toEqual(['MUSTARD']);
  });

  it('does not match short names inside other words', () => {
    expect(contains('romeinse sla')).toEqual([]);
    expect(contains('geitenkaas')).not.toContain('EGGS');
    expect(contains('tomaat')).toEqual([]);
  });

  it('knows nothing about a name it has never seen', () => {
    expect(lookupIngredient('xyzzy')).toEqual({ contains: [], mayContain: [], matched: [] });
  });
});

describe('missingAllergens', () => {
  it('flags couscous labelled without gluten', () => {
    expect(missingAllergens({ name: 'couscous', contains: [], mayContain: [] }).contains).toEqual([
      'GLUTEN_WHEAT',
    ]);
  });

  it('accepts the parent allergen or a subtype as the label', () => {
    expect(
      missingAllergens({ name: 'couscous', contains: ['GLUTEN'], mayContain: [] }).contains,
    ).toEqual([]);
    expect(
      missingAllergens({ name: 'noten', contains: ['NUTS_WALNUT'], mayContain: [] }).contains,
    ).toEqual([]);
  });

  it('does not count a trace label for something it contains', () => {
    expect(
      missingAllergens({ name: 'couscous', contains: [], mayContain: ['GLUTEN_WHEAT'] }).contains,
    ).toEqual(['GLUTEN_WHEAT']);
  });

  it('a wrong subtype is still missing', () => {
    expect(
      missingAllergens({ name: 'couscous', contains: ['GLUTEN_RYE'], mayContain: [] }).contains,
    ).toEqual(['GLUTEN_WHEAT']);
  });

  it('leaves out what someone confirmed absent on the label', () => {
    expect(
      missingAllergens({
        name: 'couscous',
        contains: [],
        mayContain: [],
        absentConfirmed: ['GLUTEN_WHEAT'],
      }).contains,
    ).toEqual([]);
  });
});

it('starch is not flour unless it says wheat', () => {
  expect(contains('tapiocazetmeel')).toEqual([]);
  expect(contains('tarwezetmeel')).toEqual(['GLUTEN_WHEAT']);
});

describe('cleanIngredientName', () => {
  it.each([
    ['Geroosterde paprika', 'Paprika'],
    ['Roasted red pepper', 'Red pepper'],
    ['Zoetzure rode ui', 'Rode ui'],
    ['Gerookt Maldon zout', 'Maldon zout'],
    ['Paprika', 'Paprika'],
    ['Matcha', 'Matcha'],
    // Nothing left: kept.
    ['Gerookt', 'Gerookt'],
    // The library knows dried apricots by their sulphites: the preparation stays.
    ['Gedroogde abrikozen', 'Gedroogde abrikozen'],
  ])('%s → %s', (name, clean) => expect(cleanIngredientName(name)).toBe(clean));
});

describe('vagueIngredient', () => {
  it('names the strictest allergens for a kind of food', () => {
    expect(vagueIngredient('Zuivel')).toEqual({ contains: ['MILK'], mayContain: [] });
    expect(vagueIngredient('Saus')).toEqual({ contains: [], mayContain: [] });
  });
  it('is null for a real ingredient, and for herbs: those are asked about instead', () => {
    expect(vagueIngredient('Kruiden')).toBeNull();
    expect(seasoningMix('Kruiden')).toBe(true);
    expect(seasoningMix('Herbs and spices')).toBe(true);
    expect(seasoningMix('Koriander')).toBe(false);
    expect(vagueIngredient('Roomkaas')).toBeNull();
    expect(vagueIngredient('Matcha')).toBeNull();
  });
});
