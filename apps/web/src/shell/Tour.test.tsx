import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { act } from 'react';
import { startTour, Tour, tourSteps } from './Tour';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function show(path: string) {
  const router = createMemoryRouter([{ path: '*', element: <Tour /> }], {
    initialEntries: [path],
  });
  render(
    <I18nProvider locale="en">
      <ServiceProvider client={createMemoryClient()} signedIn>
        <RouterProvider router={router} />
      </ServiceProvider>
    </I18nProvider>,
  );
  return router;
}

describe('Tour', () => {
  it('gives everyone the general part, then one part per role', () => {
    const parts = (p: Parameters<typeof tourSteps>[0]) => [
      ...new Set(tourSteps(p).map((s) => s.part)),
    ];
    expect(parts([])).toEqual(['general']);
    expect(parts(['table.view', 'order.create'])).toEqual(['general', 'waiter']);
    expect(parts(['kitchen.view'])).toEqual(['general', 'kitchen']);
    expect(parts(['order.create', 'kitchen.view', 'staff.manage'])).toEqual([
      'general',
      'waiter',
      'kitchen',
      'owner',
    ]);
  });

  it('opens the screen of each step', async () => {
    const router = show('/profile');
    await screen.findByRole('dialog', { name: 'Welcome to PlateGuard' });
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(router.state.location.pathname).toBe('/tables');
  });

  it('opens once by itself, and again from Profile', async () => {
    show('/profile');
    expect(await screen.findByRole('dialog', { name: 'Welcome to PlateGuard' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog', { name: 'Finding your way' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();

    show('/profile');
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();

    show('/profile');
    act(startTour);
    expect(await screen.findByRole('dialog', { name: 'Welcome to PlateGuard' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
