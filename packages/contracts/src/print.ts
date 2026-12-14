import { z } from 'zod';

/**
 * A printer that fetches its work itself (Star CloudPRNT): in the kitchen for allergy tickets,
 * or at the till (receipt) for receipts and the cash drawer.
 */
export interface PrinterSummary {
  id: string;
  name: string;
  receipt: boolean;
  /** When the printer last asked for work. Null: it has not connected yet. */
  lastSeenAt: string | null;
  /** It asked for work in the last two minutes. */
  online: boolean;
  /** The printer reported a fault on its last call (paper out, cover open). */
  fault: boolean;
  /** Tickets waiting for the printer. */
  waiting: number;
}

export const PrinterInputZ = z.strictObject({
  name: z.string().trim().min(1).max(60),
  receipt: z.boolean().default(false),
});
export type PrinterInput = z.input<typeof PrinterInputZ>;

/** POST bills/:id/receipt and till/drawer: how many receipt printers got the job. */
export interface PrintedResponse {
  printers: number;
}

export interface PrintersResponse {
  printers: PrinterSummary[];
}

/**
 * After adding a printer or asking for a new address: the path to enter in the printer as its
 * server URL. Shown once; the server keeps only a hash of the key in it.
 */
export interface PrinterAddress extends PrintersResponse {
  printerId: string;
  path: string;
}
