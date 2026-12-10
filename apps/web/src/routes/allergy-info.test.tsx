import { ALLERGY_OPTIONS } from '@plateguard/domain';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { ALLERGY_INFO } from '../allergy-info';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { TableDetailPage } from './TableDetailPage';

function renderTable() {
  const router = createMemoryRouter([{ path: '/tables/:label', element: <TableDetailPage /> }], {
    initialEntries: ['/tables/5'],
  });
  render(
    <I18nProvider locale="en">
      <ServiceProvider client={createMemoryClient()} signedIn>
        <RouterProvider router={router} />
      </ServiceProvider>
    </I18nProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('allergy explanations for the waiter', () => {
  it('has an explanation with examples for every built-in option, in both languages', () => {
    for (const o of ALLERGY_OPTIONS) {
      for (const lang of ['nl', 'en'] as const) {
        const info = ALLERGY_INFO[o.key]?.[lang];
        expect(info?.about, `${o.key} ${lang}`).toBeTruthy();
        expect(info?.examples.length, `${o.key} ${lang}`).toBeGreaterThan(0);
      }
    }
  });

  it('holding a quick button explains it instead of adding it; Add from there adds it', async () => {
    renderTable();
    const button = await screen.findByRole('button', { name: '+ Coeliac disease' });
    vi.useFakeTimers();
    fireEvent.pointerDown(button);
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    vi.useRealTimers();
    const dialog = screen.getByRole('dialog', { name: 'Coeliac disease' });
    expect(within(dialog).getByText('couscous, bulgur, seitan')).toBeTruthy();
    // The long press did not add it to the seat.
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add to this seat' }));
    await screen.findByRole('radiogroup');
    expect(screen.queryByRole('dialog')).toBeNull();
    // Once on the seat, the info button explains it again.
    fireEvent.click(screen.getByRole('button', { name: 'About Coeliac disease' }));
    expect(screen.getByRole('dialog', { name: 'Coeliac disease' })).toBeTruthy();
  });

  it('a short tap still adds at once', async () => {
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: '+ Coeliac disease' }));
    await screen.findByRole('radiogroup');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the guide explains every allergy without holding a button', async () => {
    renderTable();
    fireEvent.click(await screen.findByRole('button', { name: 'What does each allergy mean?' }));
    const guide = screen.getByRole('dialog', { name: 'Allergies explained' });
    expect(within(guide).getByText('Lactose intolerance')).toBeTruthy();
    expect(within(guide).getByText('Red meat (alpha-gal)')).toBeTruthy();
    fireEvent.click(within(guide).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
