import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AdapterRegistry } from './core/registry.js';
import { ConnectionsRepository } from './core/connections.repository.js';
import { InboxDispatcher } from './core/inbox-dispatcher.js';
import { InboxRepository } from './core/inbox.repository.js';
import {
  canVerifyWebhooks,
  isPosAdapter,
  type RawRequest,
  type WebhookReply,
} from './core/ports.js';

/**
 * How long a till that waits for an answer (Mplus' blocking webhook) is kept waiting before
 * PlateGuard answers "all well" and goes on handling in the background.
 * shortcut: Mplus does not publish its own timeout; 2.5 s is a guess, ask Mplus and set it below theirs.
 */
export const REPLY_BUDGET_MS = 2500;

/**
 * Inbound webhook layer: verify, store raw, answer fast. Translation into domain events happens
 * later in the inbox worker, so a slow or broken payload never holds up the POS.
 */
@Injectable()
export class HooksService {
  constructor(
    private readonly registry: AdapterRegistry,
    private readonly connections: ConnectionsRepository,
    private readonly inbox: InboxRepository,
    private readonly dispatcher: InboxDispatcher,
  ) {}

  async receive(
    provider: string,
    connectionId: string,
    req: RawRequest,
  ): Promise<{ stored: number; duplicates: number; reply?: WebhookReply }> {
    const adapter = this.registry.get(provider);
    const record = await this.connections.findForWebhook(provider, connectionId);
    if (!adapter || !record || !record.active)
      throw new NotFoundException({ code: 'CONNECTION_NOT_FOUND' });
    const ctx = {
      organizationId: record.organizationId,
      locationIds: [record.connection.locationId],
    };
    if (!canVerifyWebhooks(adapter) || !adapter.verifyWebhook(req, record.connection)) {
      // Shown in admin: the usual cause is a signature key or URL that differs from Square's.
      await this.inbox.storeRejected(
        ctx,
        record.connection.id,
        record.connection.locationId,
        'WEBHOOK_SIGNATURE_INVALID',
      );
      throw new UnauthorizedException({ code: 'WEBHOOK_SIGNATURE_INVALID' });
    }

    const parse = 'parseWebhook' in adapter ? adapter.parseWebhook : undefined;
    const events = parse ? parse.call(adapter, req) : [];
    let stored = 0;
    for (const event of events) {
      const isNew = await this.inbox.storeRaw(
        ctx,
        record.connection.id,
        record.connection.locationId,
        event.idempotencyKey,
        JSON.parse(JSON.stringify(event)),
      );
      if (isNew) stored++;
    }
    const replies = isPosAdapter(adapter) && adapter.replyToWebhook ? adapter : null;
    if (!replies) {
      if (stored > 0) await this.dispatcher.dispatch(record.connection.id);
      return { stored, duplicates: events.length - stored };
    }
    // Fail-safe: slow, failed or a repeat, the till hears "all well" and the waiter goes on.
    const handled =
      stored > 0 ? await this.dispatcher.dispatch(record.connection.id, REPLY_BUDGET_MS) : null;
    const logs = events.flatMap((e) => handled?.get(e.idempotencyKey) ?? []);
    const reply = replies.replyToWebhook!(record.connection, logs);
    return { stored, duplicates: events.length - stored, reply };
  }
}
