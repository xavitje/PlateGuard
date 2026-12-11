import { describe, expect, it } from 'vitest';
import { cardAt } from '../src/index.js';

const cards = [
  { name: 'Ontbijt', from: '07:00', until: '11:00' },
  { name: 'Lunch', from: '11:00', until: '17:00' },
  { name: 'Diner', from: '17:00', until: '01:00' },
];

describe('cardAt', () => {
  it.each([
    ['08:30', 'Ontbijt'],
    ['11:00', 'Lunch'],
    ['21:15', 'Diner'],
    // Past midnight the dinner card still holds.
    ['00:30', 'Diner'],
    // Closed: the first card.
    ['04:00', 'Ontbijt'],
  ])('%s → %s', (time, name) => expect(cardAt(cards, time)?.name).toBe(name));

  it('prefers a card without times over a closed one', () => {
    expect(cardAt([cards[0]!, { name: 'Bar', from: null, until: null }], '22:00')?.name).toBe(
      'Bar',
    );
  });
});
