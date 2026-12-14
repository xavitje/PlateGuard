import { describe, expect, it } from 'vitest';
import { arrangeCategories, readMenuLayout } from '../src/index.js';

const names = { food: 'Food', drinks: 'Drinks', other: 'Other' };
const cats = [
  { name: 'Starters', drink: false },
  { name: 'Mains', drink: false },
  { name: 'Wines', drink: true },
  { name: 'Coffee', drink: true },
  { name: 'Mains', drink: false },
];

describe('menu layout', () => {
  it('without a layout: food, then drinks, as they come', () => {
    expect(arrangeCategories(null, cats, names)).toEqual([
      { name: 'Food', color: 'brand', categories: ['Starters', 'Mains'] },
      { name: 'Drinks', color: 'blue', categories: ['Wines', 'Coffee'] },
    ]);
  });

  it('follows the owner, drops what is gone, and never hides a category', () => {
    const layout = readMenuLayout({
      groups: [
        { name: 'Drinks', color: 'amber', categories: ['Coffee', 'Gone', 'Wines'] },
        { name: 'Empty', color: 'rose', categories: [] },
        { name: 'Kitchen', color: 'brand', categories: ['Mains'] },
      ],
    });
    expect(arrangeCategories(layout, cats, names)).toEqual([
      { name: 'Drinks', color: 'amber', categories: ['Coffee', 'Wines'] },
      { name: 'Kitchen', color: 'brand', categories: ['Mains'] },
      { name: 'Other', color: 'slate', categories: ['Starters'] },
    ]);
  });

  it('reads a broken stored layout as none', () => {
    expect(readMenuLayout({ groups: 'x' })).toBeNull();
    expect(readMenuLayout(null)).toBeNull();
  });
});
