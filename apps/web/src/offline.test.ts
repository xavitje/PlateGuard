import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './api/client';
import { flushOutbox, outbox, type OfflineSale } from './offline';

const sale = (ref: string): OfflineSale => ({
  clientRef: ref,
  lines: [{ dishId: 'd', quantity: 1 }],
  payment: { method: 'CARD', amountCents: 300, tipCents: 0 },
});

afterEach(() => localStorage.clear());

describe('outbox', () => {
  it('sends oldest first, marks a refused sale and keeps the rest while offline', async () => {
    for (const ref of ['a', 'b', 'c']) outbox.add({ loc: 'loc', sale: sale(ref), at: 'now' });
    const tried: string[] = [];
    const booked = await flushOutbox(async (_, s) => {
      tried.push(s.clientRef);
      if (s.clientRef === 'b') throw new ApiError(400, 'AMOUNT_NOT_TOTAL');
      if (s.clientRef === 'c') throw new TypeError('Failed to fetch');
    });
    expect(booked).toBe(1);
    expect(tried).toEqual(['a', 'b', 'c']);
    expect(outbox.all().map((q) => [q.sale.clientRef, q.error])).toEqual([
      ['b', 'AMOUNT_NOT_TOTAL'],
      ['c', undefined],
    ]);
    // Next time the refused one is left alone.
    tried.length = 0;
    expect(await flushOutbox(async (_, s) => void tried.push(s.clientRef))).toBe(1);
    expect(tried).toEqual(['c']);
  });

  it('stops when the session ended, without marking anything', async () => {
    outbox.add({ loc: 'loc', sale: sale('a'), at: 'now' });
    await flushOutbox(async () => {
      throw new ApiError(401, 'UNAUTHENTICATED');
    });
    expect(outbox.all()).toMatchObject([{ sale: { clientRef: 'a' } }]);
    expect(outbox.all()[0]!.error).toBeUndefined();
  });
});
