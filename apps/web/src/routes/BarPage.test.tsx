import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { BarSale } from '@plateguard/contracts';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { I18nProvider } from '../i18n';
import { createMemoryClient } from '../api/memory-client';
import { ServiceProvider } from '../service/ServiceProvider';
import { BarPage } from './BarPage';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('BarPage', () => {
  it('lists drinks rung up at tables until the bar marks them done', async () => {
    const client = createMemoryClient();
    await client.addDrink('loc', '5', 2, 'dr-cola');
    const router = createMemoryRouter([{ path: '/bar', element: <BarPage /> }], {
      initialEntries: ['/bar'],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    const queue = await screen.findByRole('region', { name: 'From the tables' });
    expect(within(queue).getByText('1× Cola')).toBeTruthy();
    fireEvent.click(within(queue).getByRole('button', { name: 'Cola for table 5 is poured' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'From the tables' })).toBeNull(),
    );
  });

  it('sells drinks without a table, paid at once, and starts empty after the receipt', async () => {
    const router = createMemoryRouter([{ path: '/bar', element: <BarPage /> }], {
      initialEntries: ['/bar'],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={createMemoryClient()} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    // The drinks card as a grid: a category, then its drinks; it stays there for the next one.
    fireEvent.click(await screen.findByRole('button', { name: /^Beer/ }));
    const beer = screen.getByRole('button', { name: /^Add Beer/ });
    fireEvent.click(beer);
    fireEvent.click(beer);
    fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soft drinks/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Add Cola/ }));
    fireEvent.click(screen.getByRole('button', { name: 'One Beer less' }));
    const order = screen.getByRole('region', { name: 'This order' });
    expect(within(order).getByText('Beer')).toBeTruthy();

    const pay = screen.getByRole('region', { name: 'Settle' });
    // A bar sale is paid at once: no splitting.
    expect(within(pay).queryByRole('button', { name: '÷ 2' })).toBeNull();
    fireEvent.change(within(pay).getByLabelText('Cash received (€)'), { target: { value: '10' } });
    fireEvent.click(within(pay).getByRole('button', { name: /^Cash €\s8,00$/ }));

    const receipt = await screen.findByRole('region', { name: 'Receipt' });
    expect(within(receipt).getByText('Receipt 1')).toBeTruthy();
    fireEvent.click(within(receipt).getByRole('button', { name: 'Done' }));
    await screen.findByRole('button', { name: /^Beer/ });
    expect(screen.queryByRole('region', { name: 'This order' })).toBeNull();
  });

  it('keeps selling without internet and sends the sale once the connection is back', async () => {
    const client = createMemoryClient();
    const sent: BarSale[] = [];
    let online = false;
    const sell = client.sellAtBar;
    client.sellAtBar = async (l, sale) => {
      if (!online) throw new TypeError('Failed to fetch');
      sent.push(sale);
      return sell(l, sale);
    };
    const router = createMemoryRouter([{ path: '/bar', element: <BarPage /> }], {
      initialEntries: ['/bar'],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /^Soft drinks/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Add Cola/ }));
    const pay = screen.getByRole('region', { name: 'Settle' });
    fireEvent.click(within(pay).getByRole('button', { name: /^Card / }));

    const receipt = await screen.findByRole('region', { name: 'Receipt' });
    expect(within(receipt).getByText('Receipt (offline, number follows)')).toBeTruthy();
    fireEvent.click(within(receipt).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText(/^1 sale made without internet not sent yet/)).toBeTruthy();

    online = true;
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(screen.queryByText(/not sent yet/)).toBeNull());
    expect(sent).toHaveLength(1);
    expect(sent[0]!.clientRef).toMatch(/^[0-9a-f-]{36}$/);
    // The moment it was sold goes along, so the books keep it.
    expect(sent[0]!.soldAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it('prints the receipt and opens the drawer on the receipt printer at the till', async () => {
    const client = createMemoryClient();
    const router = createMemoryRouter([{ path: '/bar', element: <BarPage /> }], {
      initialEntries: ['/bar'],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    // No receipt printer yet: the drawer cannot open.
    fireEvent.click(await screen.findByRole('button', { name: 'Open drawer' }));
    expect(await screen.findByText(/^No receipt printer with a drawer/)).toBeTruthy();

    await client.admin.addPrinter('loc', { name: 'Bar', receipt: true });
    fireEvent.click(screen.getByRole('button', { name: 'Open drawer' }));
    expect(await screen.findByText(/^The drawer is opening/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Soft drinks/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Add Cola/ }));
    const pay = screen.getByRole('region', { name: 'Settle' });
    fireEvent.click(within(pay).getByRole('button', { name: /^Card / }));
    const receipt = await screen.findByRole('region', { name: 'Receipt' });
    fireEvent.click(within(receipt).getByRole('button', { name: 'Print' }));
    expect(await within(receipt).findByText(/going to the receipt printer/)).toBeTruthy();
    expect((await client.admin.printers('loc')).printers[0]!.waiting).toBe(2);
  });
});
