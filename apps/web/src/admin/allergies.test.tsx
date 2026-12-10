import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { TableDetailPage } from '../routes/TableDetailPage';
import { ServiceProvider } from '../service/ServiceProvider';
import { AllergiesPage } from './AllergiesPage';

function renderApp(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/admin/allergies', element: <AllergiesPage /> },
      { path: '/tables/:label', element: <TableDetailPage /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <I18nProvider locale="en">
      <ServiceProvider client={createMemoryClient()} signedIn>
        <RouterProvider router={router} />
      </ServiceProvider>
    </I18nProvider>,
  );
  return router;
}

afterEach(cleanup);

describe('Allergies for waiters', () => {
  it('shows the common ones as buttons and the rest in the list, intolerances as Intolerance', async () => {
    renderApp('/tables/5');
    expect(await screen.findByRole('button', { name: '+ Coeliac disease' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Lactose intolerance' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^\+ (Gluten|Milk)$/ })).toBeNull();

    const list = screen.getByRole('combobox', { name: 'Pick another allergy or intolerance…' });
    fireEvent.change(list, { target: { value: 'GLUTEN_SENSITIVITY' } });
    const severity = await screen.findByRole('radiogroup', {
      name: 'Gluten sensitivity (non-coeliac)',
    });
    expect(
      within(severity).getByRole('radio', { name: 'Intolerance' }).getAttribute('aria-checked'),
    ).toBe('true');
    // Not in the recipes: recorded as the waiter's words, checked by hand.
    fireEvent.change(list, { target: { value: 'HAND_KIWI' } });
    expect(await screen.findByRole('radiogroup', { name: 'Kiwi' })).toBeTruthy();
  });

  it("the owner's choices reach the waiter: own allergy in the list, different quick picks", async () => {
    const router = renderApp('/admin/allergies');
    const quick = await screen.findByRole('list', { name: 'What waiters see' });
    expect(within(quick).getByText('+ Coeliac disease')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Celery allergy' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Fish allergy' }));

    fireEvent.change(screen.getByLabelText(/^Name as waiters see it/), {
      target: { value: 'Rye allergy' },
    });
    fireEvent.change(screen.getByLabelText(/^What must the kitchen avoid/), {
      target: { value: 'GLUTEN_RYE' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+ Add to the list' }));
    expect(await screen.findByText('Checked as Rye')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Rye allergy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('status');

    await router.navigate('/tables/5');
    expect(await screen.findByRole('button', { name: '+ Celery allergy' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Fish allergy' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '+ Rye allergy' }));
    // Linked to an allergen: shown and checked as that allergen.
    expect(await screen.findByRole('radiogroup', { name: 'Rye' })).toBeTruthy();
  });
});
