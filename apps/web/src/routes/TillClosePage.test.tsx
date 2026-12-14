import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { TFunction } from 'i18next';
import { I18nProvider } from '../i18n';
import { createMemoryClient } from '../api/memory-client';
import { ServiceProvider } from '../service/ServiceProvider';
import { reportCsv, TillClosePage } from './TillClosePage';

afterEach(cleanup);

describe('TillClosePage', () => {
  it('shows the day, counts the cash and closes it, then lists the close', async () => {
    const client = createMemoryClient();
    await client.sellAtBar('loc', {
      lines: [{ dishId: 'dr-beer', quantity: 2 }],
      payment: { method: 'CASH', amountCents: 900, tipCents: 100, tenderedCents: 1000 },
    });
    const router = createMemoryRouter([{ path: '/bar/close', element: <TillClosePage /> }], {
      initialEntries: ['/bar/close'],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    const day = await screen.findByRole('region', { name: 'Since the last close' });
    expect(within(day).getByText('Turnover')).toBeTruthy();
    // 9,00 paid in cash and 1,00 cash tip.
    expect(within(day).getByText('Cash expected in the drawer').nextSibling?.textContent).toMatch(
      /10,00/,
    );
    fireEvent.change(screen.getByLabelText(/Cash counted/), { target: { value: '9,50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Close the day' }));
    const z = await screen.findByRole('region', { name: 'Day closed' });
    expect(within(z).getByText('Difference').nextSibling?.textContent).toMatch(/-\s?0,50|−\s?0,50/);
    expect(await screen.findByRole('button', { name: 'CSV' })).toBeTruthy();
  });

  it('lets the owner download the auditfile of a period', async () => {
    const client = createMemoryClient();
    const asked: { from: string; to: string; vatNumber: string }[] = [];
    const get = client.auditfile;
    client.auditfile = (l, q) => (asked.push(q), get(l, q));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const router = createMemoryRouter([{ path: '/bar/close', element: <TillClosePage /> }], {
      initialEntries: ['/bar/close'],
    });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <RouterProvider router={router} />
        </ServiceProvider>
      </I18nProvider>,
    );
    const section = await screen.findByRole('region', { name: 'Auditfile for the tax office' });
    fireEvent.change(within(section).getByLabelText('From'), { target: { value: '2026-01-01' } });
    fireEvent.change(within(section).getByLabelText('Up to and including'), {
      target: { value: '2026-03-31' },
    });
    fireEvent.change(within(section).getByLabelText('VAT number'), {
      target: { value: ' NL001234567B01 ' },
    });
    fireEvent.click(within(section).getByRole('button', { name: 'Download auditfile' }));
    await waitFor(() =>
      expect(asked).toEqual([
        { from: '2026-01-01', to: '2026-03-31', vatNumber: 'NL001234567B01' },
      ]),
    );
  });

  it('writes a CSV that Dutch spreadsheets open', () => {
    const csv = reportCsv(
      {
        seqFrom: 1,
        seqTo: 9,
        closedAt: null,
        bills: 1,
        totalCents: 1250,
        vat: [{ rate: 21, grossCents: 1250, vatCents: 217, netCents: 1033 }],
        corrections: { count: 0, cents: 0 },
        payments: [{ method: 'CARD', count: 1, amountCents: 1250, tipCents: 0 }],
        tipCents: 0,
        expectedCashCents: 0,
        countedCashCents: 0,
        differenceCents: 0,
        open: { bills: 0, paidCents: 0 },
      },
      ((key: string) => key) as unknown as TFunction,
    );
    expect(csv.split('\r\n')).toContain('tables:close.turnover;;12,50');
    expect(csv).toContain(';2,17\r\n');
  });
});
