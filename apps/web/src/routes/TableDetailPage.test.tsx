import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { I18nProvider } from '../i18n';
import { createMemoryClient } from '../api/memory-client';
import { ServiceProvider } from '../service/ServiceProvider';
import { DEMO_DRINKS } from '../demo';
import { TableDetailPage } from './TableDetailPage';

function renderTable(label: string, client = createMemoryClient()) {
  const router = createMemoryRouter([{ path: '/tables/:label', element: <TableDetailPage /> }], {
    initialEntries: [`/tables/${label}`],
  });
  return render(
    <I18nProvider locale="en">
      <ServiceProvider client={client} signedIn>
        <RouterProvider router={router} />
      </ServiceProvider>
    </I18nProvider>,
  );
}

afterEach(cleanup);

describe('TableDetailPage', () => {
  it('judges the menu live with the shared engine', async () => {
    renderTable('12');
    fireEvent.click(await screen.findByRole('tab', { name: /3/ }));
    expect((await screen.findAllByText('Jus → GF jus')).length).toBeGreaterThan(0);
  });

  it('names the part of a dish that cannot be fixed', async () => {
    renderTable('7');
    fireEvent.click(await screen.findByRole('tab', { name: /2/ }));
    expect((await screen.findAllByText('Cannot be fixed: Soup')).length).toBeGreaterThan(0);
  });

  it('lets the waiter change a dish while ordering, judged again on every tap', async () => {
    renderTable('12');
    fireEvent.click(await screen.findByRole('tab', { name: /3/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Adjust Steak, jus and fries' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Without' }));
    expect(within(dialog).getByText('Jus → GF jus · − Fries')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Order' }));
    expect(
      await screen.findByRole('button', { name: 'Remove Steak, jus and fries from the order' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Jus → GF jus · − Fries').length).toBeGreaterThan(0);
  });

  it('offers to change a "do not serve" dish instead of ordering it anyway', async () => {
    renderTable('12');
    fireEvent.click(await screen.findByRole('tab', { name: /3/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Order Caesar salad' }));
    const stop = await screen.findByRole('alertdialog');
    fireEvent.click(within(stop).getByRole('button', { name: 'Adjust the dish' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('group', { name: 'Croutons' })).toBeTruthy();
  });

  it('adds a dish to the seat order, and removes it again', async () => {
    renderTable('5');
    fireEvent.click(await screen.findByRole('button', { name: 'Order Tomato soup' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remove Tomato soup from the order' }),
    );
    expect(await screen.findByText('Nothing ordered yet')).toBeTruthy();
  });

  it('shows the bill with the total and the btw in it, and takes a removed dish off', async () => {
    renderTable('5');
    fireEvent.click(await screen.findByRole('button', { name: 'Order Tomato soup' }));
    await screen.findByRole('button', { name: 'Remove Tomato soup from the order' });
    const bill = await screen.findByRole('region', { name: 'Bill' });
    expect(within(bill).getByText('Total')).toBeTruthy();
    expect(within(bill).getAllByText('€ 7,50').length).toBe(2);
    expect(within(bill).getByText('€ 0,62')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Tomato soup from the order' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Bill' })).toBeNull());
  });

  it('rings up a drink on the bill and takes it off again', async () => {
    renderTable('5');
    // Drinks are on the seat's card, after the food.
    fireEvent.click(await screen.findByRole('button', { name: 'Order Beer' }));
    const bill = await screen.findByRole('region', { name: 'Bill' });
    expect(within(bill).getByText('Beer')).toBeTruthy();
    expect(within(bill).getByText('incl. 21% VAT')).toBeTruthy();
    fireEvent.click(within(bill).getByRole('button', { name: 'Take one Beer off the bill' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Bill' })).toBeNull());
  });

  it('refuses a beer for a guest with a gluten allergy, and rings up a gluten-free beer', async () => {
    renderTable('12');
    fireEvent.click(await screen.findByRole('tab', { name: /3/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Order Beer' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Not for this guest: Beer/);
    fireEvent.click(screen.getByRole('button', { name: 'Order Gluten-free beer' }));
    const bill = await screen.findByRole('region', { name: 'Bill' });
    expect(within(bill).getByText('Gluten-free beer')).toBeTruthy();
    expect(within(bill).queryByText('Beer')).toBeNull();
  });

  it('settles the bill in two equal parts, cash with change and card, and shows the receipt', async () => {
    renderTable('5');
    fireEvent.click(await screen.findByRole('button', { name: 'Order Beer' }));
    await screen.findByRole('region', { name: 'Bill' });
    fireEvent.click(screen.getByRole('button', { name: 'Order Cola' }));
    await within(screen.getByRole('region', { name: 'Bill' })).findByText(/8,00/);
    fireEvent.click(screen.getByRole('button', { name: 'Settle' }));
    const pay = await screen.findByRole('region', { name: 'Settle' });
    expect((await within(pay).findAllByText(/8,00/)).length).toBeGreaterThan(0);
    fireEvent.click(within(pay).getByRole('button', { name: '÷ 2' }));
    fireEvent.change(within(pay).getByLabelText('Cash received (€)'), { target: { value: '10' } });
    expect(within(pay).getByText(/6,00/)).toBeTruthy();
    fireEvent.click(within(pay).getByRole('button', { name: /^Cash €\s4,00$/ }));
    expect(await within(pay).findByText('Equal parts, 1 still to go')).toBeTruthy();
    fireEvent.change(within(pay).getByLabelText('Tip (€)'), { target: { value: '0,50' } });
    fireEvent.click(within(pay).getByRole('button', { name: /^Card €\s4,50$/ }));

    const receipt = await screen.findByRole('region', { name: 'Receipt' });
    expect(within(receipt).getByText('Receipt 1')).toBeTruthy();
    expect(within(receipt).getByText('Of which tip')).toBeTruthy();
    fireEvent.click(within(receipt).getByRole('button', { name: 'Done' }));
    // The table is free again: nothing on the bill.
    await screen.findByRole('tablist');
    expect(screen.queryByRole('region', { name: 'Bill' })).toBeNull();
  });

  it("suggests the restaurant's ingredients, synonyms included, and checks a pick against the recipes", async () => {
    renderTable('5');
    const input = await screen.findByPlaceholderText(/tomato/i);
    fireEvent.change(input, { target: { value: 'tomaat' } });
    fireEvent.click(await screen.findByRole('button', { name: /^Tomato/ }));
    expect(await screen.findAllByRole('radiogroup')).toHaveLength(1);
    expect(await screen.findByText(/Checked against the recipes/)).toBeTruthy();
    // Only drinks are checked by hand: they have no recipe to match an ingredient against.
    expect(screen.queryAllByText(/Check by hand: Tomato/)).toHaveLength(DEMO_DRINKS.length);
    // Picked ingredients start as Severe: the kitchen still checks traces of it by hand.
    expect(screen.getAllByText(/Check for traces of Tomato by hand/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('radio', { name: /allergy/i }));
    await waitFor(() => expect(screen.queryByText(/Check for traces of Tomato/)).toBeNull());
  });

  it('lets the waiter keep their own text for several allergies, each checked by hand', async () => {
    renderTable('5');
    const input = await screen.findByPlaceholderText(/tomato/i);
    for (const label of ['Sunflower oil', 'Lupin flour mix']) {
      fireEvent.change(input, { target: { value: label } });
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`Use “${label}”`) }));
    }
    expect(await screen.findAllByRole('radiogroup')).toHaveLength(2);
    expect(screen.getAllByText(/Check by hand: Sunflower oil/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Check by hand: Lupin flour mix/).length).toBeGreaterThan(0);
  });

  it('finds a dish in the list by search and by category', async () => {
    renderTable('5');
    const search = await screen.findByRole('searchbox', { name: 'Search a dish' });
    fireEvent.change(search, { target: { value: 'soep' } });
    expect(screen.getByText('No dish matches.')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'sóup' } });
    expect(
      screen.getAllByRole('button', { name: /^Order / }).map((b) => b.textContent),
    ).toHaveLength(1);
    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Starters' }));
    expect(
      screen.getAllByRole('button', { name: /^Order / }).map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Order Tomato soup', 'Order Caesar salad']);
  });

  it('orders from the grid: category, subcategory, dish, and stays there', async () => {
    renderTable('5');
    fireEvent.click(await screen.findByRole('button', { name: 'Grid' }));
    // Food and Drinks first.
    expect(screen.getByRole('button', { name: /^Drinks/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Food/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Mains/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Fish/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Order Special: sea bass' }));
    expect(
      await screen.findByRole('button', { name: 'Remove Special: sea bass from the order' }),
    ).toBeTruthy();
    // Still in Fish for the next one; back goes up one level.
    expect(screen.getByRole('button', { name: 'Order Special: sea bass' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mains' }));
    expect(screen.getByRole('button', { name: /^Meat/ })).toBeTruthy();
    localStorage.removeItem('pg.dishPicker');
  });

  it('shows the groups the owner made, in their order, and the rest under Other', async () => {
    const client = createMemoryClient();
    await client.admin.saveMenuLayout('demo', {
      groups: [{ name: 'Bar', color: 'amber', categories: ['Soft drinks', 'Beer'] }],
    });
    renderTable('5', client);
    fireEvent.click(await screen.findByRole('button', { name: 'Grid' }));
    const tiles = screen.getAllByRole('button', { name: /^(Bar|Other|Food|Drinks)/ });
    expect(tiles.map((b) => b.textContent?.split(/\d/)[0])).toEqual(['Bar', 'Other']);
    fireEvent.click(screen.getByRole('button', { name: /^Bar/ }));
    expect(
      screen.getAllByRole('button', { name: /^(Soft drinks|Beer)/ }).map((b) => b.textContent),
    ).toEqual([expect.stringMatching(/^Soft drinks/), expect.stringMatching(/^Beer/)]);
    localStorage.removeItem('pg.dishPicker');
  });
});
