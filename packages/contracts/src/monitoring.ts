import { z } from 'zod';

/**
 * The parts of the app whose use is counted. A page address becomes one of these before it
 * leaves the browser, so no table label, restaurant slug or id is ever sent.
 */
export const USAGE_AREAS = [
  'landing',
  'signup',
  'login',
  'tables',
  'table',
  'alerts',
  'profile',
  'admin',
  'kitchen',
  'guest-menu',
  'platform',
  'other',
] as const;
export type UsageArea = (typeof USAGE_AREAS)[number];

/** "/tables/12" -> "table", "/menu/bistro" -> "guest-menu", "/admin/recipes" -> "admin". */
export function usageArea(pathname: string): UsageArea {
  const [first = '', second] = pathname.split('/').filter(Boolean);
  if (first === '') return 'landing';
  if (first === 'tables') return second ? 'table' : 'tables';
  if (first === 'menu') return 'guest-menu';
  return (USAGE_AREAS as readonly string[]).includes(first) ? (first as UsageArea) : 'other';
}

/** POST /telemetry/view: one page seen. visit = the first page of a page load. */
export const UsageViewZ = z.strictObject({
  area: z.enum(USAGE_AREAS),
  visit: z.boolean(),
});

/** POST /telemetry/error: an error in the browser. Cut short rather than refused. */
export const ClientErrorZ = z.strictObject({
  area: z.enum(USAGE_AREAS),
  message: z.string().transform((s) => s.slice(0, 300)),
  detail: z
    .string()
    .transform((s) => s.slice(0, 1500))
    .optional(),
});
export type ClientError = z.input<typeof ClientErrorZ>;

/** One day (UTC, YYYY-MM-DD) of use and errors. */
export interface MonitoringDay {
  day: string;
  views: number;
  visits: number;
  serverErrors: number;
  clientErrors: number;
}

/** One kind of error over the last 30 days, all days together. */
export interface MonitoringError {
  source: 'server' | 'client';
  area: string;
  message: string;
  detail: string | null;
  count: number;
  lastAt: string;
}

/** GET /platform/monitoring: site use and errors, last 30 days. Counts only, nothing personal. */
export interface PlatformMonitoring {
  /** The last 30 days, oldest first, today last. */
  days: MonitoringDay[];
  /** Page views per area over the 30 days, most first. */
  areas: { area: string; views: number }[];
  /** The 50 most recent kinds of error. */
  errors: MonitoringError[];
}
