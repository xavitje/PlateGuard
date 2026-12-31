import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { MenuDish } from '@plateguard/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { DishPicker } from './DishPicker';

afterEach(cleanup);

const dish = (id: string, name: string): MenuDish => ({
  kind: 'dish',
  id,
  name,
  components: [],
  course: 1,
  category: null,
  subcategory: null,
  priceCents: null,
});

describe('DishPicker cards', () => {
  it('opens the card that applies now and switches to another', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 11, 9, 0), toFake: ['Date'] });
    render(
      <I18nProvider locale="en">
        <DishPicker
          title="Menu"
          dishes={[dish('a', 'Pancakes'), dish('b', 'Steak')]}
          cards={[
            { id: 'br', name: 'Breakfast', from: '07:00', until: '11:00', dishIds: ['a'] },
            { id: 'di', name: 'Dinner', from: '17:00', until: '23:00', dishIds: ['b'] },
          ]}
          judged={false}
          verdictOf={() => ({}) as never}
          guest={[]}
          onOrder={() => {}}
        />
      </I18nProvider>,
    );
    const breakfast = await screen.findByRole('tab', { name: 'Breakfast' });
    vi.useRealTimers();
    expect(breakfast.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Steak')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Dinner' }));
    expect(screen.getByText('Steak')).toBeTruthy();
    expect(screen.queryByText('Pancakes')).toBeNull();
  });
});
