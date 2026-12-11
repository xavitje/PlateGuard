import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Role } from '@plateguard/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createMemoryClient } from '../api/memory-client';
import { DEMO_DISHES, DEMO_SERVICE } from '../demo';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { TablesPage } from './TablesPage';

/** A restaurant without tables until someone adds the starter layout. */
function renderEmpty(role: Role = 'OWNER') {
  const base = createMemoryClient(DEMO_SERVICE, DEMO_DISHES, role);
  let empty = true;
  const client = {
    ...base,
    floors: async (l: string) => (empty ? [] : base.floors(l)),
    admin: {
      ...base.admin,
      starterFloors: async (l: string) => {
        empty = false;
        return base.admin.floors(l);
      },
    },
  };
  const router = createMemoryRouter([{ path: '/tables', element: <TablesPage /> }], {
    initialEntries: ['/tables'],
  });
  render(
    <I18nProvider locale="en">
      <ServiceProvider client={client} signedIn>
        <RouterProvider router={router} />
      </ServiceProvider>
    </I18nProvider>,
  );
}

afterEach(cleanup);

describe('TablesPage without tables', () => {
  it('the owner adds the basic layout in one tap', async () => {
    renderEmpty();
    expect(await screen.findByText('No tables yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Set up myself' }).getAttribute('href')).toBe(
      '/admin/floor-plan',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add basic layout' }));
    expect(await screen.findByRole('link', { name: 'Table 1' })).toBeTruthy();
    expect(screen.queryByText('No tables yet')).toBeNull();
  });

  it('a waiter is told to ask the owner, without the button', async () => {
    renderEmpty('WAITER');
    expect(await screen.findByText(/Ask the owner or manager/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add basic layout' })).toBeNull();
  });
});
