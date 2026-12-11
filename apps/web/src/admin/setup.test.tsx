import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { createMemoryClient } from '../api/memory-client';
import { ServiceProvider } from '../service/ServiceProvider';
import { FloorPlanPage } from './FloorPlanPage';
import { RestaurantPage } from './RestaurantPage';
import { StaffPage } from './StaffPage';
import { LocationProfileZ } from '@plateguard/contracts';

function renderPage(page: React.ReactNode) {
  return render(
    <I18nProvider locale="en">
      <ServiceProvider client={createMemoryClient()} signedIn>
        {page}
      </ServiceProvider>
    </I18nProvider>,
  );
}

afterEach(cleanup);

describe('Floor plan admin', () => {
  it('adds a table to a floor, and refuses a number that is taken', async () => {
    renderPage(<FloorPlanPage />);
    const terrace = await screen.findByRole('region', { name: 'Terrace' });
    fireEvent.click(within(terrace).getByRole('button', { name: '+ Add table' }));
    const number = within(terrace).getByLabelText('Table number');
    fireEvent.change(number, { target: { value: '1' } });
    fireEvent.click(within(terrace).getByRole('button', { name: 'Save' }));
    expect(await within(terrace).findByText('Another table already has this number.')).toBeTruthy();
    fireEvent.change(number, { target: { value: '14' } });
    fireEvent.click(within(terrace).getByRole('button', { name: 'Save' }));
    expect(await within(terrace).findByRole('button', { name: 'Edit table 14' })).toBeTruthy();
  });

  it('moves a table on the drawing and saves every table of the floor where it stands', async () => {
    const client = createMemoryClient();
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <FloorPlanPage />
        </ServiceProvider>
      </I18nProvider>,
    );
    const terrace = await screen.findByRole('region', { name: 'Terrace' });
    const tables = within(terrace).getAllByRole('button', { name: /^Edit table/ });
    const first = tables[0]!;
    const x = Number(first.dataset.x);
    fireEvent.keyDown(first, { key: 'ArrowRight', shiftKey: true });
    await waitFor(async () => {
      const [, saved] = await client.admin.floors('demo');
      expect(saved!.tables.every((tb) => tb.position)).toBe(true);
      expect(saved!.tables[0]!.position!.x).toBe(x + 5);
    });
    expect(Number(first.dataset.x)).toBe(x + 5);
  });

  it('resizes and turns the selected table, and can give it its default size back', async () => {
    const client = createMemoryClient();
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <FloorPlanPage />
        </ServiceProvider>
      </I18nProvider>,
    );
    const terrace = await screen.findByRole('region', { name: 'Terrace' });
    const first = within(terrace).getAllByRole('button', { name: /^Edit table/ })[0]!;
    const w = Number(first.dataset.w);
    const h = Number(first.dataset.h);
    fireEvent.keyDown(first, { key: '+', shiftKey: true });
    fireEvent.keyDown(first, { key: 'r' });
    await waitFor(async () => {
      const [, saved] = await client.admin.floors('demo');
      expect(saved!.tables[0]!.size).toEqual({ w: w + 5, h: h + 5 });
      expect(saved!.tables[0]!.rotation).toBe(15);
    });
    expect(Number(first.dataset.rotation)).toBe(15);

    fireEvent.click(first);
    const tools = within(terrace).getByRole('toolbar', { name: /Size and turn table/ });
    fireEvent.click(within(tools).getByRole('button', { name: /Smaller/ }));
    await waitFor(() => expect(Number(first.dataset.w)).toBe(w + 3));
    fireEvent.click(within(tools).getByRole('button', { name: /Turn left/ }));
    await waitFor(() => expect(Number(first.dataset.rotation)).toBe(0));
    fireEvent.click(within(tools).getByRole('button', { name: 'Default size' }));
    await waitFor(async () => {
      const [, saved] = await client.admin.floors('demo');
      expect(saved!.tables[0]).toMatchObject({ size: null, rotation: 0 });
    });
    expect(Number(first.dataset.w)).toBe(w);
  });

  it('adds a floor', async () => {
    renderPage(<FloorPlanPage />);
    fireEvent.change(await screen.findByLabelText('New floor'), {
      target: { value: 'First floor' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('region', { name: 'First floor' })).toBeTruthy();
  });
});

describe('Staff admin', () => {
  it('unlocks a locked PIN by setting a new one', async () => {
    renderPage(<StaffPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Sam/ }));
    expect(screen.getByText(/Locked after five wrong tries/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '4321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set PIN and unlock' }));
    expect(await screen.findByText('Has a PIN for this location.')).toBeTruthy();
  });

  it('adds a cook, and does not let you change your own roles', async () => {
    renderPage(<StaffPage />);
    fireEvent.click(await screen.findByRole('button', { name: '+ New person' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kim' } });
    fireEvent.click(screen.getByLabelText(/^Waiter/));
    fireEvent.click(screen.getByLabelText(/^Cook/));
    fireEvent.change(screen.getByLabelText(/^PIN/), { target: { value: '5678' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: /Kim\s*Cook/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Demo Waiter/ }));
    expect(screen.getByText('This is you. Someone else changes your roles.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});

describe('Staff at several locations', () => {
  it('brings someone from another location here with roles and a PIN for here', async () => {
    renderPage(<StaffPage />);
    fireEvent.click(await screen.findByRole('button', { name: /New person/ }));
    fireEvent.change(await screen.findByLabelText(/^Already works at another location/), {
      target: { value: 'u-noor' },
    });
    expect(screen.queryByLabelText('Name')).toBeNull();
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/^PIN/), { target: { value: '4321' } });
    fireEvent.click(save);
    expect(await screen.findByText(/also at Noord/)).toBeTruthy();
  });
});

describe('Restaurant profile admin', () => {
  it('renames the restaurant and gives it an address; the session shows the new name', async () => {
    const client = createMemoryClient();
    render(
      <I18nProvider locale="en">
        <ServiceProvider client={client} signedIn>
          <RestaurantPage />
        </ServiceProvider>
      </I18nProvider>,
    );
    const name = await screen.findByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Brasserie De Haven' } });
    fireEvent.change(screen.getByLabelText(/^Address/), { target: { value: 'Kade 1, Harlingen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(await client.admin.profile('demo')).toEqual({
      name: 'Brasserie De Haven',
      address: 'Kade 1, Harlingen',
      photo: '',
    });
    expect((await client.me()).locations[0]!.name).toBe('Brasserie De Haven');
  });

  it('adds a second location with the menu of this one, then renames it', async () => {
    renderPage(<RestaurantPage />);
    const list = await screen.findByRole('region', { name: 'Locations' });
    expect(within(list).getByText('You are here')).toBeTruthy();
    fireEvent.click(within(list).getByRole('button', { name: 'Add location' }));
    const names = within(list).getAllByLabelText('Name');
    fireEvent.change(names[0]!, { target: { value: 'De Haven Zuid' } });
    fireEvent.change(within(list).getByLabelText(/^Copy the menu of/), {
      target: { value: 'demo' },
    });
    fireEvent.click(within(list).getByRole('button', { name: 'Add location' }));
    expect(await within(list).findByText('De Haven Zuid')).toBeTruthy();
    expect(within(list).getByText(/login\?location=demo-/)).toBeTruthy();

    fireEvent.click(within(list).getByRole('button', { name: 'Edit' }));
    fireEvent.change(within(list).getByLabelText('Name'), { target: { value: 'Zuid' } });
    fireEvent.click(within(list).getByRole('button', { name: 'Save' }));
    expect(await within(list).findByText('Zuid')).toBeTruthy();
  });

  it('stops the restaurant only after its name is typed again', async () => {
    renderPage(<RestaurantPage />);
    const stop = await screen.findByRole('region', { name: 'Stop the restaurant' });
    fireEvent.click(within(stop).getByRole('button', { name: 'Stop the restaurant' }));
    const yes = within(stop).getByRole('button', { name: 'Stop the restaurant for good' });
    expect((yes as HTMLButtonElement).disabled).toBe(true);
    const typed = within(stop).getByLabelText(/^Type the name of your restaurant/);
    fireEvent.change(typed, { target: { value: 'Something else' } });
    expect((yes as HTMLButtonElement).disabled).toBe(true);
    const name = (await screen.findByLabelText('Name')) as HTMLInputElement;
    fireEvent.change(typed, { target: { value: ` ${name.value.toUpperCase()} ` } });
    expect((yes as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(stop).getByRole('button', { name: 'Cancel' }));
    expect(within(stop).queryByLabelText(/^Type the name/)).toBeNull();
  });
});

describe('LocationProfileZ', () => {
  it('takes an image data URL or nothing as the photo, and nothing else', () => {
    const ok = { name: 'De Haven', address: '' };
    expect(LocationProfileZ.safeParse({ ...ok, photo: '' }).success).toBe(true);
    expect(
      LocationProfileZ.safeParse({ ...ok, photo: 'data:image/jpeg;base64,/9j/4A==' }).success,
    ).toBe(true);
    expect(LocationProfileZ.safeParse({ ...ok, photo: 'https://evil.example/x.jpg' }).success).toBe(
      false,
    );
    expect(LocationProfileZ.safeParse({ ...ok, photo: 'data:text/html;base64,PGI+' }).success).toBe(
      false,
    );
    expect(LocationProfileZ.safeParse({ ...ok, name: ' ', photo: '' }).success).toBe(false);
  });
});
