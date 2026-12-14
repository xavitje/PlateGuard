import type { BarSale, BillResponse } from '@plateguard/contracts';
import { useSyncExternalStore } from 'react';
import { ApiError } from './api/client';
import { getToken } from './session';

/**
 * Working without internet. The bar keeps selling: a sale that cannot reach the server is kept
 * on this device (the outbox) and sent when the connection is back; the server books it once,
 * by the id the device gave it. Orders for the kitchen stay online only, so no allergy check is
 * ever skipped. The menu and the profile are kept on the device, so the app opens offline.
 */

const onlineStore = {
  subscribe: (cb: () => void) => {
    window.addEventListener('online', cb);
    window.addEventListener('offline', cb);
    return () => {
      window.removeEventListener('online', cb);
      window.removeEventListener('offline', cb);
    };
  },
  get: () => navigator.onLine,
};

export function useOnline(): boolean {
  return useSyncExternalStore(onlineStore.subscribe, onlineStore.get);
}

/** fetch() failed without an answer: no network. An ApiError means the server did answer. */
export const noAnswer = (e: unknown) => e instanceof TypeError;

const CACHE_PREFIX = 'pg.cache.';

/**
 * A query whose last answer is kept on this device for this session, so it shows offline and
 * after a reload; it is still fetched again at once.
 */
export function kept<T>(name: string, fn: () => Promise<T>) {
  const key = CACHE_PREFIX + name;
  return {
    queryFn: async () => {
      const v = await fn();
      try {
        localStorage.setItem(key, JSON.stringify({ token: getToken(), v }));
      } catch {
        // Storage full or blocked: it just won't open offline.
      }
      return v;
    },
    initialData: () => {
      try {
        const got = JSON.parse(localStorage.getItem(key) ?? 'null') as { token: string; v: T };
        return got && got.token === getToken() && got.token ? got.v : undefined;
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: 0,
  };
}

/** Signing out leaves nothing of the restaurant on the device, except unsent sales. */
export function forgetKept(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // Storage blocked: nothing was kept.
  }
}

export type OfflineSale = BarSale & { clientRef: string };
export interface Queued {
  loc: string;
  sale: OfflineSale;
  at: string;
  /** The server refused it (say, a price changed meanwhile): a manager must look at it. */
  error?: string;
}

const OUTBOX_KEY = 'pg.outbox';
const listeners = new Set<() => void>();
let raw: string | null = null;
let parsed: Queued[] = [];

function all(): Queued[] {
  let now: string | null = null;
  try {
    now = localStorage.getItem(OUTBOX_KEY);
  } catch {
    // Storage blocked: an empty outbox.
  }
  if (now !== raw) {
    raw = now;
    try {
      parsed = JSON.parse(now ?? '[]') as Queued[];
    } catch {
      parsed = [];
    }
  }
  return parsed;
}

function save(list: Queued[]): void {
  // shortcut: if storage is blocked (private mode) a sale made offline lives only in memory
  // until the tab closes; fine for a till device, which never runs in private mode.
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
  } catch {
    raw = null;
    parsed = list;
  }
  listeners.forEach((l) => l());
}

export const outbox = {
  all,
  add: (q: Queued) => save([...all(), q]),
  subscribe: (cb: () => void) => {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};

/** The sales of a location not yet booked on the server, the refused ones included. */
export function useOutbox(loc: string | undefined): Queued[] {
  const list = useSyncExternalStore(outbox.subscribe, all);
  return list.filter((q) => q.loc === loc);
}

let flushing: Promise<number> | null = null;

/**
 * Sends the waiting sales, oldest first. Stops at the first one without an answer (still
 * offline) or a server error, and tries again next time. A refused one is kept and marked.
 * Answers how many were booked.
 */
export function flushOutbox(send: (loc: string, sale: OfflineSale) => Promise<unknown>) {
  flushing ??= (async () => {
    let booked = 0;
    for (const q of all().filter((x) => !x.error)) {
      try {
        await send(q.loc, q.sale);
        save(all().filter((x) => x.sale.clientRef !== q.sale.clientRef));
        booked++;
      } catch (e) {
        const refused = e instanceof ApiError && e.status >= 400 && e.status < 500;
        if (!refused || e.status === 401 || e.status === 403) break;
        save(
          all().map((x) => (x.sale.clientRef === q.sale.clientRef ? { ...x, error: e.code } : x)),
        );
      }
    }
    return booked;
  })().finally(() => (flushing = null));
  return flushing;
}

/** The receipt of a sale kept offline: no number or btw yet, the server gives those. */
export function offlineReceipt(
  sale: OfflineSale,
  lines: { dishId: string; name: string; quantity: number; unitCents: number }[],
): BillResponse {
  const totalCents = lines.reduce((s, l) => s + l.quantity * l.unitCents, 0);
  return {
    id: sale.clientRef,
    status: 'PAID',
    lines: lines.map((l) => ({ ...l, seat: null })),
    totalCents,
    vat: [],
    paidCents: totalCents,
    payments: [{ ...sale.payment, tenderedCents: sale.payment.tenderedCents ?? null }],
    number: null,
    closedAt: new Date().toISOString(),
  };
}
