import { Injectable, Logger } from '@nestjs/common';
import type { PosOrderLog } from '@plateguard/contracts';

/** What the handler made of each message it handled, by the message's idempotency key. */
export type Handled = Map<string, PosOrderLog>;
type Handler = (connectionId: string) => Promise<Handled>;

/**
 * Hands stored webhook messages to whoever handles them (the POS module), without the
 * integrations module knowing that module. On serverless there is no worker running between
 * requests, so the webhook request itself handles what it stored before it answers.
 */
@Injectable()
export class InboxDispatcher {
  private readonly log = new Logger(InboxDispatcher.name);
  private handler: Handler | null = null;

  handle(handler: Handler): void {
    this.handler = handler;
  }

  /**
   * Handles the connection's waiting messages. With a budget, gives up waiting after that many
   * ms and answers null; the handling itself goes on. A failure also answers null: it stays on
   * the stored message, and the POS still gets its 200.
   */
  async dispatch(connectionId: string, budgetMs?: number): Promise<Handled | null> {
    if (!this.handler) return null;
    const run = this.handler(connectionId).catch((e: unknown) => {
      this.log.warn(`POS message not handled (${connectionId}): ${String(e)}`);
      return null;
    });
    if (budgetMs === undefined) return run;
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        this.log.warn(`POS message took over ${budgetMs} ms (${connectionId}); answered without`);
        resolve(null);
      }, budgetMs);
    });
    try {
      return await Promise.race([run, late]);
    } finally {
      clearTimeout(timer);
    }
  }
}
