import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryClient } from '../api/memory-client';
import { I18nProvider } from '../i18n';
import { ServiceProvider } from '../service/ServiceProvider';
import { importDishes } from './MenuImport';
import { MenuReview } from './MenuReview';

afterEach(cleanup);

const ing = (name: string, contains: string[] = []) => ({ name, contains, mayContain: [] });

async function setup(extra: Parameters<typeof importDishes>[2] = []) {
  const client = createMemoryClient();
  const loc = 'loc';
  // Everything already there counts as checked, so only the imported dishes are to review.
  for (const i of await client.admin.ingredients(loc))
    if (!i.verifiedAt) await client.admin.saveIngredient(loc, i.id, { ...i, verified: true });
  await importDishes(client.admin, loc, [
    {
      name: 'Hummus',
      category: 'Vega',
      priceCents: 950,
      description: null,
      components: [{ name: 'Hummus', ingredients: [ing('Chickpeas'), ing('Tahini', ['SESAME'])] }],
    },
    {
      name: 'Cheesecake',
      category: 'Desserts',
      priceCents: 800,
      description: null,
      components: [{ name: 'Filling', ingredients: [ing('Dairy', ['MILK']), ing('Mango')] }],
    },
    ...extra,
  ]);
  render(
    <I18nProvider locale="en">
      <ServiceProvider client={client} signedIn>
        <MenuReview />
      </ServiceProvider>
    </I18nProvider>,
  );
  return { client, loc };
}

describe('menu review', () => {
  it('confirms a whole dish at once and moves on', async () => {
    const { client, loc } = await setup();
    expect(await screen.findByRole('heading', { name: 'Hummus' })).toBeTruthy();
    expect(screen.getByText('1 of 2')).toBeTruthy();
    // Chickpeas list no allergen: a neutral label, so an empty row does not look forgotten.
    expect(screen.getByText('No allergens')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Correct, confirm 2 ingredients' }));
    expect(await screen.findByRole('heading', { name: 'Cheesecake' })).toBeTruthy();
    const all = await client.admin.ingredients(loc);
    expect(all.find((i) => i.name === 'Tahini')?.verifiedAt).not.toBeNull();
    expect(all.find((i) => i.name === 'Mango')?.verifiedAt).toBeNull();
  });

  it('will not confirm a dish with an unclear ingredient like "Dairy"', async () => {
    await setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    await screen.findByRole('heading', { name: 'Cheesecake' });
    expect(screen.getByText(/is a kind of food/)).toBeTruthy();
    const confirm = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Correct, confirm 2 ingredients',
    });
    expect(confirm.disabled).toBe(true);
    // Replacing it with a concrete ingredient frees the dish.
    const pick = screen.getByLabelText('Replace Dairy with another ingredient');
    fireEvent.change(pick, {
      target: { value: within(pick).getByRole('option', { name: 'Tahini' }).getAttribute('value') },
    });
    await waitFor(() => expect(screen.queryByText(/is a kind of food/)).toBeNull());
  });

  it('asks once what a herb mix holds, and adds what was ticked', async () => {
    const { client, loc } = await setup([
      {
        name: 'Chicken',
        category: 'Mains',
        priceCents: 1800,
        description: null,
        components: [{ name: 'Chicken', ingredients: [ing('Herbs'), ing('Chicken')] }],
      },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    await screen.findByRole('heading', { name: 'Chicken' });
    expect(screen.queryByText(/is a kind of food/)).toBeNull();
    const confirm = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Correct, confirm 2 ingredients',
    });
    expect(confirm.disabled).toBe(true);
    expect(screen.getByText('Does this contain celery, mustard, sesame or gluten?')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Mustard/ }));
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    await screen.findByText(/every dish has been reviewed/);
    const herbs = (await client.admin.ingredients(loc)).find((i) => i.name === 'Herbs');
    expect(herbs?.verifiedAt).not.toBeNull();
    expect(herbs?.contains).toEqual(['MUSTARD']);
  });
});
