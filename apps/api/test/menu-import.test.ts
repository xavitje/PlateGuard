import { describe, expect, it, vi } from 'vitest';
import { MenuImportService } from '../src/modules/recipes/menu-import.service.js';

describe('menu import', () => {
  it('says it is not set up when the server has no API key', async () => {
    const key = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    await expect(
      new MenuImportService().extract({ files: [{ mediaType: 'image/png', data: 'x' }] }, ['MILK']),
    ).rejects.toMatchObject({ response: { code: 'MENU_IMPORT_NOT_CONFIGURED' }, status: 503 });
    if (key) process.env.ANTHROPIC_API_KEY = key;
  });

  it('reads drinks with their btw, and drops what is not a drink price', async () => {
    const service = new MenuImportService();
    vi.spyOn(service as unknown as { read: () => Promise<unknown> }, 'read').mockResolvedValue({
      drinks: [
        { name: ' Beer ', nameNl: 'Bier', category: 'Bieren', priceCents: 450, vatRate: 21 },
        { name: '', nameNl: 'Spa rood', category: null, priceCents: -5, vatRate: 9 },
        { name: '', nameNl: '', category: null, priceCents: null, vatRate: 9 },
      ],
    });
    const r = await service.extractDrinks({ files: [{ mediaType: 'image/png', data: 'x' }] });
    expect(r.drinks).toEqual([
      { name: 'Beer', nameNl: 'Bier', category: 'Bieren', priceCents: 450, vatRate: 21 },
      { name: 'Spa rood', nameNl: 'Spa rood', category: null, priceCents: null, vatRate: 9 },
    ]);
  });
});
