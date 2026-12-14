import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { createMemoryClient } from '../api/memory-client';
import { ServiceProvider } from '../service/ServiceProvider';
import { MenuImport } from './MenuImport';
import { MenuPage } from './MenuPage';
import { RecipesPage } from './RecipesPage';

function renderPage(page: React.ReactNode, locale: 'en' | 'nl' = 'en') {
  return render(
    <I18nProvider locale={locale}>
      <ServiceProvider client={createMemoryClient()} signedIn>
        {page}
      </ServiceProvider>
    </I18nProvider>,
  );
}

afterEach(cleanup);

describe('Recipes admin', () => {
  it('adds an ingredient with its allergens, verified', async () => {
    renderPage(<RecipesPage />);
    fireEvent.click(await screen.findByRole('button', { name: '+ New ingredient' }));
    fireEvent.change(screen.getByLabelText(/Name in English/), { target: { value: 'Pesto' } });
    const contains = screen.getByRole('group', { name: 'Contains' });
    fireEvent.click(await within(contains).findByRole('button', { name: 'Nuts' }));
    fireEvent.click(screen.getByLabelText(/Verified against the label/));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const row = await screen.findByRole('button', { name: 'Pesto' });
    expect(row.getAttribute('aria-current')).toBe('true');
    expect(
      within(contains).getByRole('button', { name: 'Nuts' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('fills in gluten for couscous and will not verify it without, unless the label says so', async () => {
    renderPage(<RecipesPage />);
    fireEvent.click(await screen.findByRole('button', { name: '+ New ingredient' }));
    const name = screen.getByLabelText(/Name in English/);
    fireEvent.change(name, { target: { value: 'Couscous' } });
    fireEvent.blur(name);
    const contains = screen.getByRole('group', { name: 'Contains' });
    const wheat = await within(contains).findByRole('button', { name: 'Wheat' });
    expect(wheat.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(wheat);
    expect(screen.getByRole('alert').textContent).toContain('Gluten (wheat)');
    fireEvent.click(screen.getByLabelText(/Verified against the label/));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/library expects an allergen/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Label checked: no/));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Checked on the label/)).toBeTruthy();
  });

  it('lets the owner check a kind of food like "Dairy" anyway, with a hint, not a block', async () => {
    renderPage(<RecipesPage />);
    fireEvent.click(await screen.findByRole('button', { name: '+ New ingredient' }));
    fireEvent.change(screen.getByLabelText(/Name in English/), { target: { value: 'Dairy' } });
    const verified = screen.getByLabelText<HTMLInputElement>(/Verified against the label/);
    expect(verified.disabled).toBe(false);
    expect(screen.getByText(/is a kind of food/)).toBeTruthy();
    fireEvent.click(verified);
    expect(screen.getByText(/You checked .* yourself/)).toBeTruthy();
  });

  it('builds a dish from components, in plate order', async () => {
    renderPage(<RecipesPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Dishes' }));
    fireEvent.click(await screen.findByRole('button', { name: '+ New dish' }));
    fireEvent.change(screen.getByLabelText(/Name in English/), { target: { value: 'Fries' } });
    const add = screen.getByRole('combobox', { name: 'Add a component' });
    await within(add).findByRole('option', { name: 'Fries' });
    fireEvent.change(add, { target: { value: 'c-fries' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: 'Fries' })).toBeTruthy();
  });
});

describe('Ingredient names and deleting', () => {
  it('shows the Dutch name to a Dutch user, the English one where there is none', async () => {
    renderPage(<RecipesPage />, 'nl');
    fireEvent.click(await screen.findByRole('button', { name: '+ Nieuw ingrediënt' }));
    fireEvent.change(screen.getByLabelText(/Naam in het Nederlands/), {
      target: { value: 'Prei' },
    });
    fireEvent.change(screen.getByLabelText(/Naam in het Engels/), { target: { value: 'Leek' } });
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(await screen.findByRole('button', { name: /^Prei/ })).toBeTruthy();
    // A demo ingredient without a Dutch name keeps its English one.
    expect(screen.getByRole('button', { name: 'Butter' })).toBeTruthy();
  });

  it('deletes an unused ingredient after a confirmation, never one a component uses', async () => {
    renderPage(<RecipesPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Butter' }));
    expect(await screen.findByText(/You can delete it once no component uses it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete ingredient' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '+ New ingredient' }));
    fireEvent.change(screen.getByLabelText(/Name in English/), { target: { value: 'Spare' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete ingredient' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Spare/ })).toBeNull());
  });
});

describe('Menu admin', () => {
  it('publishes the draft as a new version after a confirmation', async () => {
    renderPage(<MenuPage />);
    expect(await screen.findByText(/Version 1 is live/)).toBeTruthy();
    const publish = screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement;
    expect(publish.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Tomato soup'));
    await waitFor(() => expect(publish.disabled).toBe(false));
    fireEvent.click(publish);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, publish now' }));
    expect(await screen.findByText(/Version 2 is live/)).toBeTruthy();
    expect(screen.getByText('The live menu matches the draft.')).toBeTruthy();
  });
});

describe('Menu cards', () => {
  it('adds a lunch card with its own times and dishes, published on its own', async () => {
    renderPage(<MenuPage />);
    expect(await screen.findByText(/Version 1 is live/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '+ Card' }));
    const tab = await screen.findByRole('tab', { name: 'Card 2' });
    await waitFor(() => expect(tab.getAttribute('aria-selected')).toBe('true'));
    expect(await screen.findByText(/Nothing published yet/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Card name'), { target: { value: 'Lunch' } });
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '11:00' } });
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Save' });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Until'), { target: { value: '17:00' } });
    fireEvent.click(save);
    expect(await screen.findByRole('tab', { name: 'Lunch' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Tomato soup'));
    const publish = screen.getByRole<HTMLButtonElement>('button', { name: 'Publish' });
    await waitFor(() => expect(publish.disabled).toBe(false));
    fireEvent.click(publish);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, publish now' }));
    expect(await screen.findByText(/Version 1 is live/)).toBeTruthy();
    // Published: the card can no longer be deleted.
    expect(screen.queryByRole('button', { name: 'Delete card' })).toBeNull();
  });

  it('gives a card days and copies it with the same dishes for the next period', async () => {
    renderPage(<MenuPage />);
    expect(await screen.findByText(/Version 1 is live/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Card name'), { target: { value: 'Week 1' } });
    fireEvent.change(screen.getByLabelText('Valid from'), { target: { value: '2999-01-08' } });
    fireEvent.change(screen.getByLabelText('Valid until'), { target: { value: '2999-01-01' } });
    expect(screen.getByText('The end date is before the start date.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Valid from'), { target: { value: '2999-01-01' } });
    fireEvent.change(screen.getByLabelText('Valid until'), { target: { value: '2999-01-07' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    // Not yet on today: the tab says so.
    expect(await screen.findByRole('tab', { name: /^Week 1\W+later/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copy for the next period' }));
    const copy = await screen.findByRole('tab', { name: /^Week 1 \(copy\)\W+later/ });
    await waitFor(() => expect(copy.getAttribute('aria-selected')).toBe('true'));
    expect((screen.getByLabelText('Valid from') as HTMLInputElement).value).toBe('2999-01-08');
    expect((screen.getByLabelText('Valid until') as HTMLInputElement).value).toBe('2999-01-14');
    expect((screen.getByLabelText('Tomato soup') as HTMLInputElement).checked).toBe(true);
  });
});

describe('Menu import', () => {
  it('puts the imported dishes on a new card in one go', async () => {
    const client = createMemoryClient();
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <MenuImport onReview={() => {}} />
        </ServiceProvider>
      </I18nProvider>,
    );
    const pdf = new File(['%PDF-1.4'], 'lunch.pdf', { type: 'application/pdf' });
    // jsdom's File has no arrayBuffer.
    pdf.arrayBuffer = async () => new TextEncoder().encode('%PDF-1.4').buffer as ArrayBuffer;
    fireEvent.change(await screen.findByLabelText('Menu photos or PDF'), {
      target: { files: [pdf] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Read menu' }));
    const select = await screen.findByLabelText(/^On card/);
    fireEvent.change(select, { target: { value: 'new' } });
    const save = screen.getByRole<HTMLButtonElement>('button', { name: /Add 1 dish/ });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Card name'), { target: { value: 'Lunch' } });
    fireEvent.click(save);
    await waitFor(async () => {
      const lunch = (await client.admin.menus('loc')).find((c) => c.name === 'Lunch');
      expect(lunch).toBeTruthy();
      expect((await client.admin.menuDraft('loc', lunch!.id)).dishIds).toHaveLength(1);
    });
  });
});

describe('Dishes to another card', () => {
  it('moves a shift-click range of dishes to the lunch card', async () => {
    const client = createMemoryClient();
    const loc = 'loc';
    const first = (await client.admin.menuDraft(loc)).dishIds;
    expect(first.length).toBeGreaterThanOrEqual(3);
    await client.admin.createMenu(loc, { name: 'Lunch' });
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <MenuPage />
        </ServiceProvider>
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Dishes to another card' }));
    const boxes = within(screen.getByText(/Shift-click/).parentElement!).getAllByRole('checkbox');
    // boxes[0] is "All"; tick the 2nd dish, shift-click the last: everything from the 2nd on.
    fireEvent.click(boxes[2]!);
    fireEvent.click(boxes.at(-1)!, { shiftKey: true });
    const moving = first.length - 1;
    fireEvent.click(screen.getByRole('button', { name: `Move ${moving} dishes` }));
    await waitFor(async () => {
      const lunch = (await client.admin.menus(loc)).find((c) => c.name === 'Lunch')!;
      expect((await client.admin.menuDraft(loc, lunch.id)).dishIds).toEqual(first.slice(1));
    });
    expect((await client.admin.menuDraft(loc)).dishIds).toEqual(first.slice(0, 1));
  });
});
