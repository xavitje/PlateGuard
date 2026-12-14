#!/usr/bin/env node
/**
 * Plays MplusKASSA against a PlateGuard webhook, so the add-on can be tried without a till:
 * it signs each message the way Mplus does (HMAC-SHA256 under the Base64-decoded secret,
 * Base64 in X-Mplus-Signature), posts it to <url>/<event>, checks the signature of the answer
 * and shows a pop-up the way the till would.
 *
 *   node scripts/mplus-sim.mjs --url https://…/api/hooks/mplus/<connection-id> --secret <base64>
 *     [--table 4] [--article 1001] [--name "Pasta pesto"] [--seat 2] [--allergy noten]
 *     [--course 1] [--pick 2]
 *
 * The scenario: startSession, addSessionLine (with "Stoel n" and "Allergie: x" as preparation
 * methods), the same event again with the picked option when a pop-up came back,
 * kitchenStartCourse and completeSession.
 *
 * shortcut: the bodies follow Mplus' public examples (developers.mpluskassa.nl, webhooks); field
 * names that are not on those pages (session.table, preparationMethods) are PlateGuard's
 * assumptions, to be checked against a test account. Fields Mplus also sends (sender,
 * priceIncl) are left out where PlateGuard does not read them.
 */
import { createHmac, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({
  options: {
    url: { type: 'string' },
    secret: { type: 'string' },
    table: { type: 'string', default: '4' },
    article: { type: 'string', default: '1001' },
    name: { type: 'string', default: 'Pasta pesto' },
    seat: { type: 'string', default: '2' },
    allergy: { type: 'string', default: 'noten' },
    course: { type: 'string', default: '1' },
    pick: { type: 'string', default: '2' },
  },
});
if (!o.url || !o.secret) {
  console.error('Usage: node scripts/mplus-sim.mjs --url <webhook url> --secret <base64 key>');
  process.exit(2);
}

export const sign = (secret, body) =>
  createHmac('sha256', Buffer.from(secret, 'base64')).update(body).digest('base64');

let counter = 0;
async function send(event, payload) {
  const body = JSON.stringify({
    event: {
      eventName: event,
      eventCounter: ++counter,
      eventTimestamp: new Date().toISOString(),
      eventBlocking: true,
    },
    ...payload,
  });
  const started = Date.now();
  const res = await fetch(`${o.url.replace(/\/$/, '')}/${event}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Mplus-Subscription-Id': 'plateguard-sim',
      'X-Mplus-Signature': sign(o.secret, body),
    },
    body,
  });
  const text = await res.text();
  const ms = Date.now() - started;
  const given = res.headers.get('x-mplus-signature');
  const signed = given
    ? given === sign(o.secret, text)
      ? 'signed ok'
      : 'SIGNATURE WRONG'
    : 'not signed';
  console.log(`\n→ ${event}: HTTP ${res.status} in ${ms} ms, ${signed}`);
  console.log(`  ${text}`);
  let reply = {};
  try {
    reply = JSON.parse(text);
  } catch {
    console.log('  (not JSON: the till would show an error)');
  }
  if (reply.dialog) {
    console.log(`  POP-UP: ${reply.dialog.dialogTitle}`);
    for (const opt of reply.dialog.dialogOptions ?? [])
      console.log(`    [${opt.optionId}] ${opt.optionName}`);
  }
  return reply;
}

const sessionId = randomUUID();
const table = { number: Number(o.table) };
const line = {
  lineId: randomUUID(),
  articleNumber: Number(o.article),
  text: o.name,
  quantity: 1,
  priceIncl: 14.5,
  preparationMethods: [
    { lineId: randomUUID(), text: `Stoel ${o.seat}` },
    ...(o.allergy ? [{ lineId: randomUUID(), text: `Allergie: ${o.allergy}` }] : []),
  ],
};
const session = (lines) => ({ session: { sessionId, table, lines } });

await send('startSession', session([]));
const added = { addSessionLine: { line }, ...session([line]) };
const reply = await send('addSessionLine', added);
if (reply.dialog) {
  console.log(`  (the waiter picks ${o.pick})`);
  await send('addSessionLine', { ...added, dialog: { selectedDialogOptionIds: [Number(o.pick)] } });
}
await send('kitchenStartCourse', {
  tableOrder: { number: 1 },
  table,
  course: { courseNumber: Number(o.course), name: 'Gang', sequenceNumber: Number(o.course) },
});
await send('completeSession', session([line]));
