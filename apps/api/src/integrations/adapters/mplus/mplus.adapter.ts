/**
 * MplusKASSA. Mplus sends webhooks itself: set up in the till under Beheer > Instellingen >
 * Webhooks with an endpoint URL, a subscription id and a secret key. Mplus posts to the URL
 * with the event's name after it (…/hooks/mplus/<connection>/addSessionLine) and signs the
 * body with HMAC-SHA256 under the Base64-decoded key, Base64 in X-Mplus-Signature.
 *
 * Every session event carries the session with all its lines, so a message is the whole
 * order as it stands; lines PlateGuard already placed are skipped by their id.
 *
 * Field names are from developers.mpluskassa.nl/webhooks/json-definitions: session.table
 * .number, session.lines[] with lineId, articleNumber, text, quantity, and
 * preparationMethods[] (sub-lines whose text is the preparation, such as "Allergie: melk").
 * shortcut: unverified against a live Mplus installation, and Mplus has no seats: a
 * preparation method "Stoel 2" gives the seat. Check both with the Tier 1 test account.
 *
 * Blocking webhooks: on addSessionLine Mplus waits for the answer. A plate that is not safe
 * gets a pop-up ("dialog") on the till; Mplus sends the event again with the picked option in
 * dialog.selectedDialogOptionIds, which goes in the log. Every answer is signed like Mplus'
 * own messages. Anything else, a slow or failed handling included, answers {}: the till goes on.
 * shortcut: from the public pages only (influencing-user-flow-with-dialog-options); the exact
 * timeout and whether the till checks our signature are unknown. See docs/mplus-addon.md.
 *
 * Config: none needed. Secrets (encrypted): webhookSecret (Base64, as Mplus shows it), set
 * with the webhook in admin.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { CanonicalMenuItem, CanonicalOrder, PosOrderLog } from '@plateguard/contracts';
import type {
  Capability,
  Connection,
  ConnectResult,
  HealthStatus,
  InboundEvent,
  PosAdapter,
  RawRequest,
  WebhookReply,
} from '../../core/ports.js';
import { seatInText, tableInText } from '../../core/pos-text.js';

export const SIGNATURE_HEADER = 'x-mplus-signature';

interface MplusLine {
  lineId?: string;
  extLineId?: string;
  articleNumber?: number | string;
  text?: string;
  quantity?: number | string;
  preparationMethods?: MplusLine[];
}

export interface MplusSession {
  sessionId?: string;
  table?: { number?: number | string; subNumber?: number | string; tableName?: string };
  lines?: MplusLine[];
}

export interface MplusEvent {
  session?: MplusSession;
  /** Sent again after a pop-up, with what the waiter picked. */
  dialog?: { selectedDialogOptionIds?: number[] };
  /** kitchenStartCourse: the table and the course the waiter called. */
  table?: { number?: number | string; tableName?: string };
  course?: { courseNumber?: number | string };
  /** Mplus sends our answer back when it found an error in it; nothing to handle then. */
  original?: unknown;
  tableOrder?: { orderId?: string };
  order?: { orderId?: string };
}

/** Outcomes the waiter is warned about on the till. ADAPTABLE and better go to the kitchen. */
const WARN: Record<string, string> = {
  DO_NOT_SERVE: 'niet serveren',
  UNKNOWN: 'niet te controleren, vraag de keuken',
  CAUTION: 'let op, overleg met de keuken',
};

/** The pop-up's options. The ids come back in dialog.selectedDialogOptionIds. */
export const DIALOG_OPTIONS = [
  { optionId: 1, optionName: 'Regel verwijderen, ander gerecht kiezen' },
  { optionId: 2, optionName: 'Gast is ingelicht, toch doorgeven' },
] as const;

/** Events that end or remove an order. */
const CLOSING = new Set(['completeSession', 'cancelSession', 'creditSession']);

export function mplusSignature(secretBase64: string, body: Buffer | string): string {
  return createHmac('sha256', Buffer.from(secretBase64, 'base64')).update(body).digest('base64');
}

export function toCanonicalOrder(e: MplusEvent, event = ''): CanonicalOrder | null {
  const s = e.session;
  const id = e.tableOrder?.orderId ?? s?.sessionId ?? e.order?.orderId;
  if (!s || !id) return null;
  const tableNo = s.table?.number;
  const table = tableNo === undefined ? tableInText(s.table?.tableName) : String(tableNo);
  return {
    externalOrderId: id,
    ...(table ? { externalTableRef: table } : {}),
    openedAt: new Date().toISOString(),
    status: event === 'cancelSession' ? 'CANCELLED' : CLOSING.has(event) ? 'CLOSED' : 'OPEN',
    lines: (s.lines ?? []).flatMap((l, i) => {
      const quantity = Math.floor(Number(l.quantity ?? 1));
      if (l.articleNumber === undefined || !(quantity > 0)) return [];
      const modifiers = (l.preparationMethods ?? []).flatMap((p) =>
        p.text?.trim() ? [p.text.trim()] : [],
      );
      const seat = seatInText(...modifiers);
      return [
        {
          externalLineId: l.lineId ?? l.extLineId ?? `${id}:${i}`,
          externalItemId: String(l.articleNumber),
          name: l.text ?? String(l.articleNumber),
          quantity,
          ...(seat !== undefined ? { seat } : {}),
          modifiers,
        },
      ];
    }),
  };
}

export class MplusAdapter implements PosAdapter {
  readonly provider = 'mplus';
  readonly version = '0.1.0';
  readonly kinds = ['POS'] as const;

  capabilities(): Promise<Capability[]> {
    return Promise.resolve(['order.read', 'order.webhook', 'order.seat']);
  }

  /** Mplus calls us; there is nothing to call back without its API account. */
  async connect(): Promise<ConnectResult> {
    return { ok: true };
  }

  async health(conn: Connection): Promise<HealthStatus> {
    return conn.secrets.webhookSecret ? { ok: true } : { ok: false, detail: 'SECRET_MISSING' };
  }

  /** shortcut: Mplus' article list needs its SOAP API (Tier 1 access); items appear once rung up. */
  async listMenuItems(): Promise<CanonicalMenuItem[]> {
    return [];
  }

  async pullOrders(): Promise<CanonicalOrder[]> {
    return [];
  }

  verifyWebhook(req: RawRequest, conn: Connection): boolean {
    const secret = conn.secrets.webhookSecret;
    const given = req.headers[SIGNATURE_HEADER];
    const sig = Array.isArray(given) ? given[0] : given;
    if (!secret || !sig) return false;
    const a = Buffer.from(mplusSignature(secret, req.body));
    const b = Buffer.from(sig);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  /** The event's name is the last part of the URL, which the hooks route passes as a header. */
  parseWebhook(req: RawRequest): InboundEvent[] {
    let e: MplusEvent;
    try {
      e = JSON.parse(req.body.toString('utf8')) as MplusEvent;
    } catch {
      return [];
    }
    if (e.original !== undefined) return [];
    const event = String(req.headers['x-plateguard-event'] ?? '');
    const idem = () => createHash('sha256').update(event).update(req.body).digest('hex');
    if (event === 'kitchenStartCourse') {
      const table =
        e.table?.number !== undefined ? String(e.table.number) : tableInText(e.table?.tableName);
      const number = Number(e.course?.courseNumber);
      if (!table || !(number > 0)) return [];
      return [
        {
          idempotencyKey: idem(),
          type: 'course.called',
          course: { externalTableRef: table, number },
        },
      ];
    }
    const order = toCanonicalOrder(e, event);
    if (!order) return [];
    const idempotencyKey = idem();
    const picked = (e.dialog?.selectedDialogOptionIds ?? []).flatMap(
      (id) => DIALOG_OPTIONS.find((o) => o.optionId === id)?.optionName ?? [],
    );
    return [
      {
        idempotencyKey,
        type: 'order.updated',
        order,
        ...(picked.length > 0 ? { choice: picked.join(', ') } : {}),
      },
    ];
  }

  /** A pop-up for the new plates that are not safe; {} when there are none. */
  replyToWebhook(conn: Connection, handled: PosOrderLog[]): WebhookReply {
    const warnings = handled.flatMap((log) =>
      log.lines.flatMap((l) => {
        const what = l.verdict && WARN[l.verdict];
        if (!what) return [];
        return [`${l.name}${l.seat ? `, stoel ${l.seat}` : ''}: ${what}`];
      }),
    );
    const body = JSON.stringify(
      warnings.length === 0
        ? {}
        : {
            dialog: {
              required: true,
              allowMultipleOptions: false,
              dialogTitle: `Allergie! ${[...new Set(warnings)].join('; ')}`,
              dialogOptions: DIALOG_OPTIONS,
            },
          },
    );
    const secret = conn.secrets.webhookSecret;
    return {
      headers: secret ? { 'X-Mplus-Signature': mplusSignature(secret, body) } : {},
      body,
    };
  }
}
