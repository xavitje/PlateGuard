import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { DrinksPage, importDrinks } from './DrinksPage';

afterEach(cleanup);

function renderPage(client = createMemoryClient()) {
  render(
    <I18nProvider locale="en">
      <ServiceProvider client={client} signedIn>
        <MemoryRouter>
          <DrinksPage />
        </MemoryRouter>
      </ServiceProvider>
    </I18nProvider>,
  );
  return client;
}

describe('Drinks admin', () => {
  it('makes a drink with a price and btw, without course or components', async () => {
    const client = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: '+ New drink' }));
    expect(screen.queryByLabelText('Course')).toBeNull();
    fireEvent.change(screen.getByLabelText(/Name in English/), { target: { value: 'Lager' } });
    // The name says beer: gluten (barley) is filled in, and the owner checks the label.
    fireEvent.blur(screen.getByLabelText(/Name in English/));
    fireEvent.click(screen.getByLabelText(/Allergens checked on the label/));
    // A new category: picked from the list as "Add new", then typed.
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: '__new__' } });
    fireEvent.change(screen.getByLabelText('New Category'), { target: { value: 'Beer' } });
    fireEvent.change(screen.getByLabelText(/Price/), { target: { value: '4,50' } });
    fireEvent.change(screen.getByLabelText(/VAT|Btw/), { target: { value: '21' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: /Lager/ })).toBeTruthy();
    const saved = (await client.admin.dishes('demo')).find((d) => d.name === 'Lager');
    expect(saved).toMatchObject({
      drink: true,
      category: 'Beer',
      priceCents: 450,
      vatRate: 21,
      course: 0,
      contains: ['GLUTEN_BARLEY'],
      allergensChecked: true,
    });
  });

  it('keeps a gluten-free beer free of gluten', async () => {
    const client = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: '+ New drink' }));
    const name = screen.getByLabelText(/Name in English/);
    fireEvent.change(name, { target: { value: 'Gluten-free beer' } });
    fireEvent.blur(name);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: /Gluten-free beer/ })).toBeTruthy();
    const saved = (await client.admin.dishes('demo')).find((d) => d.name === 'Gluten-free beer');
    expect(saved).toMatchObject({ contains: [], allergensChecked: false });
  });

  it('reads a drinks menu and adds the checked drinks once', async () => {
    const client = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Scan a drinks menu/ }));
    const scan = screen.getByRole('region', { name: 'Scan a drinks menu' });
    const pdf = new File(['x'], 'card.pdf', { type: 'application/pdf' });
    // jsdom's File cannot read itself.
    pdf.arrayBuffer = async () => new Uint8Array([120]).buffer;
    fireEvent.change(within(scan).getByLabelText(/files/i), {
      target: { files: [pdf] },
    });
    fireEvent.click(within(scan).getByRole('button', { name: /Read/ }));
    expect(await within(scan).findByText('House red, glass')).toBeTruthy();
    fireEvent.click(within(scan).getByRole('button', { name: 'Add 2 drinks' }));
    expect(await within(scan).findByText('2 drinks added.')).toBeTruthy();
    const drinks = (await client.admin.dishes('demo')).filter((d) => d.drink);
    expect(drinks.map((d) => [d.name, d.vatRate])).toEqual([
      ['Fresh mint tea', 9],
      ['House red, glass', 21],
    ]);
    // The same card again adds nothing.
    const again = await client.admin.importDrinks('demo', { files: [] });
    expect(await importDrinks(client.admin, 'demo', again.drinks, drinks)).toBe(0);
  });
});
