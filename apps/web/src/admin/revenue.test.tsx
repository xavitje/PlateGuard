import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import i18next from 'i18next';
import { presetRange, revenueCsv, RevenuePage } from './RevenuePage';

afterEach(cleanup);

describe('Revenue', () => {
  it('picks the right dates for each period', () => {
    // 14 December 2026 is a Monday.
    expect(presetRange('week', '2026-12-16')).toEqual({ from: '2026-12-14', to: '2026-12-16' });
    expect(presetRange('week', '2026-12-14')).toEqual({ from: '2026-12-14', to: '2026-12-14' });
    expect(presetRange('month', '2026-12-16')).toEqual({ from: '2026-12-01', to: '2026-12-16' });
    expect(presetRange('lastMonth', '2026-03-05')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(presetRange('lastMonth', '2026-01-10')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(presetRange('year', '2026-12-16')).toEqual({ from: '2026-01-01', to: '2026-12-16' });
  });

  it('shows the turnover, per product, of what was sold', async () => {
    const client = createMemoryClient();
    await client.sellAtBar('demo', {
      lines: [
        { dishId: 'dr-beer', quantity: 2 },
        { dishId: 'dr-cola', quantity: 1 },
      ],
      payment: { method: 'CARD', amountCents: 1250, tipCents: 0 },
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <MemoryRouter>
            <RevenuePage />
          </MemoryRouter>
        </ServiceProvider>
      </I18nProvider>,
    );
    const products = await screen.findByRole('region', { name: 'Per product' });
    const beer = within(products).getByText('Beer').closest('tr')!;
    expect(within(beer).getByText('2')).toBeTruthy();
    expect(within(beer).getByText(/9,00/)).toBeTruthy();
    expect(screen.getAllByText(/12,50/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('radio', { name: 'Today' }));
    expect(screen.getByRole('radio', { name: 'Today' }).getAttribute('aria-checked')).toBe('true');
    expect(await screen.findByRole('region', { name: 'Per day' })).toBeTruthy();
    const today = presetRange(
      'today',
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()),
    );
    const csv = revenueCsv(await client.revenue('demo', today), i18next.t.bind(i18next));
    expect(csv).toContain('Beer;2;9,00\r\n');
  });
});
