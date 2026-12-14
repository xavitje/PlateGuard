import type { TenantTx } from '@plateguard/db';
import { billTotals, vatIn } from '@plateguard/domain';
import { startOfDay } from '../incident/visit.repository.js';

/**
 * The Auditfile Afrekensystemen (XAA 3.2) of one location over a period: every paid bill as a
 * cash transaction with its lines, btw and payments, and every day close as a Z-report event.
 * Schema: XmlAuditfileAfrekensystemen3.2.xsd (www.auditfiles.nl), from softwarepakketten.nl.
 * Codes (transaction, line, payment, event types) are PlateGuard's own and are explained under
 * basics, each tied to the predefined code of the standard.
 */

const TIME_ZONE = 'Europe/Amsterdam';

export interface AuditLine {
  id: string;
  dishId: string | null;
  name: string;
  quantity: number;
  unitCents: number;
  vatRate: number;
  reason: string | null;
  createdById: string;
  createdAt: Date;
}

export interface AuditBill {
  id: string;
  number: number;
  label: string;
  openedById: string;
  closedAt: Date;
  lines: AuditLine[];
  payments: {
    method: 'CASH' | 'CARD';
    amountCents: number;
    createdById: string;
    createdAt: Date;
  }[];
}

export interface AuditData {
  from: string;
  to: string;
  created: Date;
  company: string;
  vatNumber: string;
  location: { id: string; name: string; address: string | null };
  bills: AuditBill[];
  /** Day closes (Z) and cash drawer openings (DRAWER), from the till journal. */
  events: {
    seq: number;
    type: 'Z' | 'DRAWER';
    userId: string;
    billId: string | null;
    at: Date;
    text: string;
  }[];
  users: Map<string, string>;
}

/** A uuid without dashes: ids in the standard hold at most 35 characters. */
const id = (uuid: string) => uuid.replaceAll('-', '');
const money = (cents: number) => (cents / 100).toFixed(2);
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function local(d: Date): { date: string; time: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}:${p.second}` };
}

type Node = [string, string | number | Node[] | null | undefined];
const xml = (nodes: Node[], depth = 1): string =>
  nodes
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([name, v]) => {
      const pad = '  '.repeat(depth);
      return Array.isArray(v)
        ? `${pad}<${name}>\n${xml(v, depth + 1)}${pad}</${name}>\n`
        : `${pad}<${name}>${esc(String(v))}</${name}>\n`;
    })
    .join('');

const RATES = [0, 9, 21];
const vatId = (rate: number) => `BTW${rate}`;
/** Our codes, with the predefined code of the standard they stand for. */
const BASICS: [type: string, code: string, predefined: string | null, desc: string][] = [
  ['16', 'SALE', '16001', 'Verkoop, betaald'],
  ['06', 'LINE', null, 'Verkochte regel'],
  ['06', 'CORR', null, 'Correctie van een eerdere regel'],
  ['17', 'CASH', '17001', 'Contant'],
  ['17', 'CARD', '17002', 'Pin of kaart (losse terminal)'],
  ['18', 'Z', '18008', 'Dagafsluiting (Z-rapport) met geteld kasgeld'],
  ['18', 'DRAWER', '18003', 'Kassalade geopend (bij contante betaling of zonder verkoop)'],
];

export function auditfileXml(d: AuditData): string {
  const firstSeen = new Map<string, Date>();
  const seen = (key: string, at: Date) => {
    const was = firstSeen.get(key);
    if (!was || at < was) firstSeen.set(key, at);
  };
  for (const b of d.bills) {
    seen(b.openedById, b.closedAt);
    for (const l of b.lines) {
      seen(l.createdById, l.createdAt);
      if (l.dishId) seen(`dish:${l.dishId}`, l.createdAt);
    }
    for (const p of b.payments) seen(p.createdById, p.createdAt);
  }
  for (const e of d.events) seen(e.userId, e.at);
  const articles = new Map<string, string>();
  for (const l of d.bills.flatMap((b) => b.lines)) if (l.dishId) articles.set(l.dishId, l.name);

  const transactions: Node[] = d.bills.map((b) => {
    const { totalCents, vat } = billTotals(b.lines);
    const vatCents = vat.reduce((s, v) => s + v.vatCents, 0);
    const at = local(b.closedAt);
    const lines: Node[] = b.lines.map((l, i) => {
      const gross = Math.abs(l.quantity * l.unitCents);
      const lineVat = vatIn(gross, l.vatRate);
      const when = local(l.createdAt);
      return [
        'ctLine',
        [
          ['nr', i + 1],
          ['lineID', id(l.id)],
          ['lineType', l.quantity < 0 ? 'CORR' : 'LINE'],
          ['artID', l.dishId && id(l.dishId)],
          ['qnt', Math.abs(l.quantity)],
          ['lineAmntIn', money(gross)],
          ['lineAmntEx', money(gross - lineVat)],
          ['amntTp', l.quantity < 0 ? 'D' : 'C'],
          ['ppu', money(l.unitCents)],
          ['empID', id(l.createdById)],
          ['cashTransLineDescr', l.reason ? `${l.name} (${l.reason})` : l.name],
          ['lineDate', when.date],
          ['lineTime', when.time],
          [
            'vat',
            [
              ['vatID', vatId(l.vatRate)],
              ['vatPerc', l.vatRate],
              ['vatAmnt', money(lineVat)],
              ['vatAmntTp', l.quantity < 0 ? 'D' : 'C'],
              ['vatBasAmnt', money(gross - lineVat)],
            ],
          ],
        ],
      ];
    });
    const booked = b.payments.reduce((t, p) => (p.createdAt > t ? p.createdAt : t), b.closedAt);
    return [
      'cashtransaction',
      [
        ['nr', b.number],
        ['transID', id(b.id)],
        ['transType', 'SALE'],
        ['transAmntIn', money(Math.abs(totalCents))],
        ['transAmntEx', money(Math.abs(totalCents - vatCents))],
        ['totVatAmnt', money(Math.abs(vatCents))],
        ['totPaidAmnt', money(b.payments.reduce((s, p) => s + p.amountCents, 0))],
        ['amntTp', totalCents < 0 ? 'D' : 'C'],
        ['empID', id(b.openedById)],
        ['transDate', at.date],
        ['transTime', at.time],
        ['bookDate', local(booked).date],
        ['bookTime', local(booked).time],
        ['desc', b.label],
        ...lines,
        ...vat.map((v): Node => [
          'vat',
          [
            ['vatID', vatId(v.rate)],
            ['vatPerc', v.rate],
            ['vatAmnt', money(Math.abs(v.vatCents))],
            ['vatAmntTp', v.grossCents < 0 ? 'D' : 'C'],
            ['vatBasAmnt', money(Math.abs(v.netCents))],
          ],
        ]),
        ...b.payments.map((p): Node => [
          'payment',
          [
            ['paymentType', p.method],
            ['paidAmnt', money(p.amountCents)],
            ['empID', id(p.createdById)],
            ['curCode', 'EUR'],
          ],
        ]),
      ],
    ];
  });

  const total = d.bills.reduce((s, b) => s + billTotals(b.lines).totalCents, 0);
  const totalEx =
    total -
    d.bills.reduce((s, b) => s + billTotals(b.lines).vat.reduce((t, v) => t + v.vatCents, 0), 0);
  const userIds = [...firstSeen.keys()].filter((k) => !k.startsWith('dish:'));
  const body: Node[] = [
    [
      'header',
      [
        ['fiscalYear', d.from.slice(0, 4)],
        ['startDate', d.from],
        ['endDate', d.to],
        ['curCode', 'EUR'],
        ['dateCreated', local(d.created).date],
        ['softwareDesc', 'PlateGuard'],
        ['softwareVersion', '1'],
      ],
    ],
    [
      'company',
      [
        ['companyName', d.company],
        ['taxRegistrationCountry', 'NL'],
        ['taxRegIdent', d.vatNumber],
        [
          'vatCodes',
          RATES.map((r): Node => [
            'vatCode',
            [
              ['vatID', vatId(r)],
              ['vatDesc', `${r}% btw`],
            ],
          ]),
        ],
        [
          'employees',
          userIds.map((u): Node => {
            const at = local(firstSeen.get(u)!);
            return [
              'employee',
              [
                ['empID', id(u)],
                ['dateOfEntry', at.date],
                ['timeOfEntry', at.time],
                ['surname', d.users.get(u) ?? '?'],
              ],
            ];
          }),
        ],
        [
          'articles',
          [...articles].map(([dish, name]): Node => [
            'article',
            [
              ['artID', id(dish)],
              ['dateOfEntry', local(firstSeen.get(`dish:${dish}`)!).date],
              ['artDesc', name],
            ],
          ]),
        ],
        [
          'location',
          [
            ['name', d.location.name.slice(0, 100)],
            [
              'basics',
              BASICS.map(([type, code, predefined, desc]): Node => [
                'basic',
                [
                  ['basicType', type],
                  ['basicID', code],
                  ['predefinedBasicID', predefined],
                  ['basicDesc', desc],
                ],
              ]),
            ],
            [
              'cashregister',
              [
                ['registerID', id(d.location.id)],
                ['regDesc', `PlateGuard, ${d.location.name}`],
                ['totTransAmntIn', money(total)],
                ['totTransAmntEx', money(totalEx)],
                ...d.events.map((c): Node => {
                  const at = local(c.at);
                  return [
                    'event',
                    [
                      ['eventID', c.seq],
                      ['eventType', c.type],
                      ['transID', c.billId && id(c.billId)],
                      ['empID', id(c.userId)],
                      ['eventDate', at.date],
                      ['eventTime', at.time],
                      ['eventText', c.text],
                    ],
                  ];
                }),
                ...transactions,
              ],
            ],
          ],
        ],
      ],
    ],
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<auditfile xmlns="http://www.auditfiles.nl/XAA/3.2">\n' +
    xml(body) +
    '</auditfile>\n'
  );
}

/** What goes in the auditfile of a location for the days from..to (both included). */
export async function auditfileData(
  tx: TenantTx,
  q: { locationId: string; from: string; to: string; vatNumber: string },
): Promise<AuditData> {
  const start = startOfDay(q.from);
  const dayAfter = new Date(Date.parse(`${q.to}T00:00:00Z`) + 86_400_000).toISOString();
  const until = startOfDay(dayAfter.slice(0, 10));
  const [location, bills, closes] = await Promise.all([
    tx.location.findUniqueOrThrow({
      where: { id: q.locationId },
      select: { id: true, name: true, address: true, organization: { select: { name: true } } },
    }),
    tx.bill.findMany({
      where: {
        locationId: q.locationId,
        status: 'PAID',
        closedAt: { gte: start, lt: until },
      },
      include: {
        lines: { orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { number: 'asc' },
    }),
    tx.tillJournal.findMany({
      where: {
        locationId: q.locationId,
        kind: { in: ['CLOSE', 'DRAWER'] },
        createdAt: { gte: start, lt: until },
      },
      orderBy: { seq: 'asc' },
    }),
  ]);
  const userIds = new Set<string>([
    ...bills.flatMap((b) => [
      b.openedById,
      ...b.lines.map((l) => l.createdById),
      ...b.payments.map((p) => p.createdById),
    ]),
    ...closes.map((c) => c.userId),
  ]);
  const users = await tx.user.findMany({
    where: { id: { in: [...userIds] } },
    select: { id: true, name: true },
  });
  return {
    from: q.from,
    to: q.to,
    created: new Date(),
    company: location.organization.name,
    vatNumber: q.vatNumber,
    location: { id: location.id, name: location.name, address: location.address },
    bills: bills.map((b) => ({ ...b, number: b.number!, closedAt: b.closedAt! })),
    events: closes.map((c) => {
      const p = c.payload as {
        countedCashCents?: number;
        expectedCashCents?: number;
        reason?: string;
      };
      return {
        seq: c.seq,
        type: c.kind === 'CLOSE' ? ('Z' as const) : ('DRAWER' as const),
        userId: c.userId,
        billId: c.billId,
        at: c.createdAt,
        text:
          c.kind === 'CLOSE'
            ? `Geteld ${money(p.countedCashCents ?? 0)}, verwacht ${money(p.expectedCashCents ?? 0)}`
            : p.reason === 'NO_SALE'
              ? 'Zonder verkoop'
              : 'Contante betaling',
      };
    }),
    users: new Map(users.map((u) => [u.id, u.name])),
  };
}
