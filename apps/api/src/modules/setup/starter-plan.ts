import type { TenantTx } from '@plateguard/db';
import { randomBytes } from 'node:crypto';

type Table = { label: string; seats: number; shape: 'ROUND' | 'SQUARE'; x: number; y: number };

const twos = (labels: string[], y: number) =>
  labels.map((label, i) => ({
    label,
    seats: 2,
    shape: 'ROUND' as const,
    x: ((i + 0.5) * 100) / labels.length,
    y,
  }));
const fours = (labels: string[], y: number) =>
  twos(labels, y).map((t) => ({ ...t, seats: 4, shape: 'SQUARE' as const }));

/** Inside 1 to 8, the terrace in the twenties, as many restaurants number them. */
const STARTER: { name: { nl: string; en: string }; tables: Table[] }[] = [
  {
    name: { nl: 'Begane grond', en: 'Ground floor' },
    tables: [...twos(['1', '2', '3', '4'], 22), ...fours(['5', '6', '7', '8'], 74)],
  },
  {
    name: { nl: 'Terras', en: 'Terrace' },
    tables: [...twos(['21', '22', '23'], 25), ...fours(['24', '25', '26'], 72)],
  },
];

/**
 * A ground floor and a terrace with a few tables for two and four, so a new restaurant can start
 * serving and move or rename the tables later. Only for a location without active tables: an
 * empty floor with the same name is filled, not doubled. Returns false when there were tables.
 */
export async function addStarterPlan(
  tx: TenantTx,
  locationId: string,
  locale: string,
): Promise<boolean> {
  if (await tx.servicePoint.count({ where: { locationId, active: true } })) return false;
  const floors = await tx.floor.findMany({ where: { locationId } });
  let sortOrder = Math.max(-1, ...floors.map((f) => f.sortOrder));
  for (const floor of STARTER) {
    const name = locale === 'en' ? floor.name.en : floor.name.nl;
    const found = floors.find((f) => f.name.trim().toLowerCase() === name.toLowerCase());
    const floorId =
      found?.id ??
      (await tx.floor.create({ data: { locationId, name, sortOrder: ++sortOrder } })).id;
    await tx.servicePoint.createMany({
      data: floor.tables.map((t) => ({
        ...t,
        locationId,
        floorId,
        qrToken: randomBytes(12).toString('base64url'),
      })),
    });
  }
  return true;
}
