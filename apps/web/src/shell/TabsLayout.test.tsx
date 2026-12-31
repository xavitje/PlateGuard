import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { TabsLayout } from './TabsLayout';

afterEach(cleanup);

describe('App frame', () => {
  it('keeps the app navigation when admin is open, with Admin marked as current', async () => {
    const router = createMemoryRouter(
      [
        {
          element: <TabsLayout />,
          children: [
            { path: '/tables', element: <p>Tables screen</p> },
            {
              path: '/admin',
              element: <Outlet />,
              children: [{ path: 'recipes', element: <p>Recipes screen</p> }],
            },
          ],
        },
      ],
      { initialEntries: ['/admin/recipes'] },
    );
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={createMemoryClient(undefined, undefined, 'OWNER')} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    expect(await screen.findByText('Recipes screen')).toBeTruthy();
    const navs = await screen.findAllByRole('navigation', { name: 'Main menu' });
    const tabBar = navs.at(-1)!;
    const admin = await within(tabBar).findByRole('link', { name: 'Admin' });
    expect(admin.getAttribute('aria-current')).toBe('page');
    expect(within(tabBar).getByRole('link', { name: 'Tables' })).toBeTruthy();
  });
});

describe('Admin', () => {
  it('shows the groups and the sections of the open group above the screen', async () => {
    const { AdminLayout } = await import('../routes/AdminPage');
    const router = createMemoryRouter(
      [
        {
          element: <TabsLayout />,
          children: [
            {
              path: '/admin',
              element: <AdminLayout />,
              children: [{ path: 'menus', element: <p>Menus screen</p> }],
            },
          ],
        },
      ],
      { initialEntries: ['/admin/menus'] },
    );
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={createMemoryClient(undefined, undefined, 'OWNER')} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    expect(await screen.findByText('Menus screen')).toBeTruthy();
    const groups = await screen.findByRole('navigation', { name: 'Admin' });
    const group = await within(groups).findByRole('link', { name: 'Menu' });
    expect(group.getAttribute('aria-current')).toBeTruthy();
    expect(within(groups).queryByRole('link', { name: 'Webhooks' })).toBeNull();

    const tabs = screen.getByRole('navigation', { name: 'Menu' });
    expect(within(tabs).getByRole('link', { name: 'Recipes' })).toBeTruthy();
    expect(within(tabs).getByRole('link', { name: 'Allergies' })).toBeTruthy();
  });
});
