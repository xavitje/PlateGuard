import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { LEGAL_DOCS, legalText } from './docs';
import { LegalPage } from './LegalPage';

afterEach(cleanup);

const open = (path: string) =>
  render(
    <I18nProvider locale="nl">
      <RouterProvider
        router={createMemoryRouter([{ path: '/legal/:doc', element: <LegalPage /> }], {
          initialEntries: [path],
        })}
      />
    </I18nProvider>,
  );

describe('Legal pages', () => {
  it('shows headings and lists, and marks details still to fill in', async () => {
    open('/legal/voorwaarden');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Algemene voorwaarden' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: '11. Aansprakelijkheid' })).toBeTruthy();
    expect(screen.getAllByText('[KVK-NUMMER]')[0]!.tagName).toBe('MARK');
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(3);
  });

  it('fills every {placeholder} with a company detail', () => {
    for (const d of LEGAL_DOCS) expect(legalText(d)).not.toMatch(/\{\w+\}/);
  });

  it('shows the not-found screen for an unknown page', async () => {
    open('/legal/onbekend');
    expect(await screen.findByRole('link', { name: 'PlateGuard' })).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
  });
});
