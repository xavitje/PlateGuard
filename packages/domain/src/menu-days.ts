import { dateOfDay, dayNumber } from './till.js';

/** Specials and weekly cards: the days a card is on the menu, as "YYYY-MM-DD". */
export interface CardDays {
  startsOn: string | null;
  endsOn: string | null;
}

/**
 * The restaurant day at this moment (ms since epoch): it turns at 04:00, so a special of the 15th
 * stays on through the late service into the 16th. shortcut: one time zone for all locations, add
 * one per location when a restaurant outside the Netherlands signs up.
 */
export const serviceDay = (now: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(now - 4 * 3_600_000);

/** Whether a card with these days is on the menu that day. */
export const onDay = (c: CardDays, day: string) =>
  (!c.startsOn || c.startsOn <= day) && (!c.endsOn || day <= c.endsOn);

/**
 * The period right after this one, as long as it: 15-21 Dec becomes 22-28 Dec, a day special the
 * next day. A whole calendar month becomes the next whole month. Open-ended: no days.
 */
export function nextPeriod({ startsOn, endsOn }: CardDays): CardDays {
  if (!startsOn || !endsOn) return { startsOn: null, endsOn: null };
  const next = dayNumber(endsOn) + 1;
  const first = dateOfDay(next);
  if (startsOn.endsWith('-01') && first.endsWith('-01')) {
    const [y, m] = first.split('-').map(Number) as [number, number];
    const after = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    return { startsOn: first, endsOn: dateOfDay(dayNumber(after) - 1) };
  }
  return { startsOn: first, endsOn: dateOfDay(next + dayNumber(endsOn) - dayNumber(startsOn)) };
}
