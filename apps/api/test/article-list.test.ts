import { describe, expect, it } from 'vitest';
import { parseArticleList } from '../src/modules/pos/article-list.js';

describe('article list from the till', () => {
  it('reads number and name with any separator, skips headers, empties and repeats', () => {
    const text = [
      'Artikelnummer;Omschrijving',
      '1001;Broodsoep',
      '"1002";"Pasta pesto"',
      '',
      '1003\tTiramisu',
      '1004,Bier,4.50',
      '1001;Soep (dubbel)',
      ';geen nummer',
      '1005;',
    ].join('\r\n');
    expect(parseArticleList(text)).toEqual([
      { externalItemId: '1001', name: 'Broodsoep' },
      { externalItemId: '1002', name: 'Pasta pesto' },
      { externalItemId: '1003', name: 'Tiramisu' },
      { externalItemId: '1004', name: 'Bier' },
    ]);
  });
});
