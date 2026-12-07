import 'reflect-metadata';
import { Logger, NotFoundException, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ErrorFilter } from '../src/modules/monitoring/error.filter.js';
import type { MonitoringService } from '../src/modules/monitoring/monitoring.service.js';

// Nest logs each crash too; not needed here.
Logger.overrideLogger(false);

function setup() {
  const serverError = vi.fn(() => Promise.resolve());
  const filter = new ErrorFilter({ serverError } as unknown as MonitoringService);
  const reply = vi.fn();
  // What Nest hands the filter at runtime: the HTTP adapter that sends the answer.
  Object.assign(filter, { applicationRef: { isHeadersSent: () => false, reply, end: vi.fn() } });
  const req = { method: 'POST', route: { path: '/api/locations/:locationId/orders' } };
  const host = {
    getType: () => 'http',
    getArgByIndex: (i: number) => [req, {}][i],
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
  } as unknown as ArgumentsHost;
  return { filter, serverError, reply, host };
}

describe('ErrorFilter', () => {
  it('counts a crash under its route pattern, then answers 500 as usual', async () => {
    const { filter, serverError, reply, host } = setup();
    await filter.catch(new TypeError('x is undefined'), host);
    expect(serverError).toHaveBeenCalledWith(
      expect.objectContaining({
        area: 'POST /api/locations/:locationId/orders',
        message: 'TypeError: x is undefined',
      }),
    );
    expect(reply).toHaveBeenCalledWith({}, expect.anything(), 500);
  });

  it('keeps a database error to its name and code, and skips 4xx', async () => {
    const { filter, serverError, host } = setup();
    const db = Object.assign(new Error('Unique constraint failed: "Jan" already there'), {
      name: 'PrismaClientKnownRequestError',
      code: 'P2002',
    });
    await filter.catch(db, host);
    expect(serverError).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'PrismaClientKnownRequestError P2002' }),
    );
    await filter.catch(new NotFoundException(), host);
    expect(serverError).toHaveBeenCalledTimes(1);
  });
});
