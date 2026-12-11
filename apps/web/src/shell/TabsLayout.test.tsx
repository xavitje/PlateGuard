import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

describe('Admin in the sidebar', () => {
  it('shows the groups, folds away on a click, and puts the sections of a group above the screen', async () => {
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
    const sidebar = (await screen.findAllByRole('navigation', { name: 'Main menu' }))[0]!;
    // The Admin entry waits for the user's permissions, which can land after the screen.
    const toggle = await within(sidebar).findByRole('button', { name: 'Admin' });
    const group = await within(sidebar).findByRole('link', { name: 'Menu' });
    expect(group.getAttribute('aria-current')).toBe('page');
    expect(within(sidebar).queryByRole('link', { name: 'Webhooks' })).toBeNull();

    const tabs = screen.getByRole('navigation', { name: 'Menu' });
    expect(within(tabs).getByRole('link', { name: 'Recipes' })).toBeTruthy();
    expect(within(tabs).getByRole('link', { name: 'Allergies' })).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(sidebar).queryByRole('link', { name: 'Menu' })).toBeNull();
    fireEvent.click(toggle);
    expect(within(sidebar).getByRole('link', { name: 'Menu' })).toBeTruthy();
  });
});
