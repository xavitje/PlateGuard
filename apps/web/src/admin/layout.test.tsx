import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { LayoutPage } from './LayoutPage';

afterEach(cleanup);

describe('Layout admin', () => {
  it('saves the groups the owner arranges, and restores the defaults', async () => {
    const client = createMemoryClient();
    await client.admin.saveDish('demo', null, {
      name: 'Lager',
      category: 'Beer',
      drink: true,
      componentIds: [],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <MemoryRouter>
            <LayoutPage />
          </MemoryRouter>
        </ServiceProvider>
      </I18nProvider>,
    );
    // Starts from the defaults: Food, then Drinks.
    const names = await screen.findAllByLabelText('Group name');
    expect(names.map((n) => (n as HTMLInputElement).value)).toEqual(['Food', 'Drinks']);
    fireEvent.click(screen.getByRole('button', { name: 'Move Drinks up' }));
    fireEvent.change(screen.getAllByLabelText('Group name')[0]!, { target: { value: 'Bar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () =>
      expect((await client.menu('demo', 'en')).layout?.groups.map((g) => g.name)).toEqual([
        'Bar',
        'Food',
      ]),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    await waitFor(async () => expect((await client.menu('demo', 'en')).layout).toBeNull());
  });
});
