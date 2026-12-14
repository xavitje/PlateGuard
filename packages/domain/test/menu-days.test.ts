import { describe, expect, it } from 'vitest';
import { nextPeriod, onDay, serviceDay } from '../src/menu-days.js';

describe('menu days', () => {
  it('a card is on between its days, both ends included', () => {
    const week = { startsOn: '2026-12-15', endsOn: '2026-12-21' };
    expect(onDay(week, '2026-12-14')).toBe(false);
    expect(onDay(week, '2026-12-15')).toBe(true);
    expect(onDay(week, '2026-12-21')).toBe(true);
    expect(onDay(week, '2026-12-22')).toBe(false);
    expect(onDay({ startsOn: null, endsOn: null }, '2030-01-01')).toBe(true);
    expect(onDay({ startsOn: '2026-12-15', endsOn: null }, '2027-06-01')).toBe(true);
  });

  it('the day turns at 04:00 Amsterdam time', () => {
    // 01:30 on the 16th in Amsterdam (UTC+1) still counts as the 15th.
    expect(serviceDay(Date.parse('2026-12-16T00:30:00Z'))).toBe('2026-12-15');
    expect(serviceDay(Date.parse('2026-12-16T03:30:00Z'))).toBe('2026-12-16');
  });

  it('the next period is as long as this one', () => {
    expect(nextPeriod({ startsOn: '2026-12-15', endsOn: '2026-12-21' })).toEqual({
      startsOn: '2026-12-22',
      endsOn: '2026-12-28',
    });
    expect(nextPeriod({ startsOn: '2026-12-15', endsOn: '2026-12-15' })).toEqual({
      startsOn: '2026-12-16',
      endsOn: '2026-12-16',
    });
    expect(nextPeriod({ startsOn: '2027-01-01', endsOn: '2027-01-31' })).toEqual({
      startsOn: '2027-02-01',
      endsOn: '2027-02-28',
    });
    expect(nextPeriod({ startsOn: '2026-12-01', endsOn: '2026-12-31' })).toEqual({
      startsOn: '2027-01-01',
      endsOn: '2027-01-31',
    });
    expect(nextPeriod({ startsOn: '2026-12-15', endsOn: null })).toEqual({
      startsOn: null,
      endsOn: null,
    });
  });
});
