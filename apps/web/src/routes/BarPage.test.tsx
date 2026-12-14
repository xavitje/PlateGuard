import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { I18nProvider } from '../i18n';
import { createMemoryClient } from '../api/memory-client';
import { ServiceProvider } from '../service/ServiceProvider';
import { BarPage } from './BarPage';

afterEach(cleanup);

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
    const beer = await screen.findByRole('button', { name: /^Add Beer/ });
    fireEvent.click(beer);
    fireEvent.click(beer);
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
    await screen.findByRole('button', { name: /^Add Beer/ });
    expect(screen.queryByRole('region', { name: 'This order' })).toBeNull();
  });
});
