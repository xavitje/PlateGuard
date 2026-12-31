import type {
  AlertKind,
  Assessment,
  Choice,
  DrinkAllergens,
  GuestAllergy,
  Outcome,
  Permission,
  ResolvedDish,
  SearchableIngredient,
} from '@plateguard/domain';
import { z } from 'zod';
import { GuestAllergyZ, IdZ } from './common.js';
import type { AllergyOptions } from './admin.js';

/** PUT /locations/:locationId/tables/:label/seats/:seat */
export const SeatUpdateZ = z.strictObject({
  allergies: z.array(GuestAllergyZ).max(40),
  noAllergy: z.boolean().default(false),
});
export type SeatUpdate = z.infer<typeof SeatUpdateZ>;
/** What a client sends: severity and noAllergy may be left out. */
export type SeatUpdateInput = z.input<typeof SeatUpdateZ>;

/** A change the waiter picks when ordering: leave a component off, or swap it. */
export const ChoiceZ = z.discriminatedUnion('action', [
  z.strictObject({ componentId: IdZ, action: z.literal('OMIT') }),
  z.strictObject({ componentId: IdZ, action: z.literal('SUBSTITUTE'), substituteId: IdZ }),
]);

/** POST /locations/:locationId/tables/:label/seats/:seat/orders */
export const OrderCreateZ = z.strictObject({
  dishId: IdZ,
  /** One per component at most; the engine judges the plate with them. */
  choices: z
    .array(ChoiceZ)
    .max(20)
    .refine((c) => new Set(c.map((x) => x.componentId)).size === c.length)
    .optional(),
  /** Required when the dish is "do not serve" for this guest: why the waiter orders it anyway. */
  note: z.string().trim().max(300).optional(),
});
export type OrderCreate = z.infer<typeof OrderCreateZ>;

/** POST /locations/:id/tables/:label/seats/:seat/drinks: one drink on the bill, no allergy check. */
export const DrinkAddZ = z.strictObject({ dishId: IdZ });
export type DrinkAdd = z.infer<typeof DrinkAddZ>;

/** POST /locations/:id/tables/:label/bill/corrections: one drink off the bill, with the reason. */
export const BillCorrectionZ = z.strictObject({
  dishId: IdZ,
  seat: z.number().int().min(1).max(99).nullable(),
  reason: z.string().trim().min(1).max(200),
});
export type BillCorrection = z.infer<typeof BillCorrectionZ>;

const CentsZ = z.number().int().min(0).max(10_000_000);

/**
 * POST /locations/:id/tables/:label/bill/payments: part or all of what is due. A card is typed
 * on a separate terminal, so only cash has money handed over (for the change).
 */
export const PaymentInputZ = z
  .strictObject({
    method: z.enum(['CASH', 'CARD']),
    amountCents: CentsZ.min(1),
    tipCents: CentsZ.default(0),
    tenderedCents: CentsZ.optional(),
  })
  .refine(
    (p) =>
      p.tenderedCents === undefined ||
      (p.method === 'CASH' && p.tenderedCents >= p.amountCents + p.tipCents),
    { path: ['tenderedCents'] },
  );
export type PaymentInput = z.infer<typeof PaymentInputZ>;

/**
 * POST /locations/:id/bar/sales: drinks sold at the bar, paid at once for the exact total.
 * clientRef: the device's own id for the sale, so a sale sent again after being offline is
 * booked once. soldAt: when a sale kept offline was made; the server uses it if it is recent.
 */
export const BarSaleZ = z.strictObject({
  clientRef: z.uuid().optional(),
  soldAt: z.iso.datetime().optional(),
  lines: z
    .array(z.strictObject({ dishId: IdZ, quantity: z.number().int().min(1).max(99) }))
    .min(1)
    .max(50),
  payment: PaymentInputZ,
});
export type BarSale = z.infer<typeof BarSaleZ>;

/**
 * GET /locations/:id/till/auditfile: the Auditfile Afrekensystemen of the days from..to (both
 * included, at most a year), with the btw number the tax office knows the business by.
 */
export const AuditfileQueryZ = z
  .strictObject({
    from: z.iso.date(),
    to: z.iso.date(),
    vatNumber: z.string().trim().max(30).default(''),
  })
  .refine(atMostAYear, { message: 'from..to must be at most a year, from first' });
export type AuditfileQuery = z.infer<typeof AuditfileQueryZ>;

function atMostAYear(q: { from: string; to: string }): boolean {
  return q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000;
}

/** GET /locations/:id/till/revenue: turnover of the days from..to (both included, at most a year). */
export const RevenueQueryZ = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine(atMostAYear, { message: 'from..to must be at most a year, from first' });
export type RevenueQuery = z.infer<typeof RevenueQueryZ>;

/**
 * Turnover of a period from the bills paid in it: totals as on the day close, then per day (or
 * per month over a range of more than two months) and per product.
 */
export interface RevenueResponse {
  from: string;
  to: string;
  bills: number;
  totalCents: number;
  vat: { rate: number; grossCents: number; vatCents: number; netCents: number }[];
  corrections: { count: number; cents: number };
  payments: { method: 'CASH' | 'CARD'; count: number; amountCents: number; tipCents: number }[];
  tipCents: number;
  unit: 'day' | 'month';
  periods: { period: string; bills: number; totalCents: number }[];
  products: { name: string; quantity: number; totalCents: number }[];
}

/** POST /locations/:id/till/close: the cash counted in the drawer; the day is then closed. */
export const TillCloseZ = z.strictObject({ countedCashCents: CentsZ });
export type TillClose = z.infer<typeof TillCloseZ>;

export const SeatParamZ = z.coerce.number().int().min(1).max(99);

// Responses. Plain types: the server builds them, the app reads them.

/** The emoji someone can pick as their profile picture. */
export const AVATAR_EMOJIS = [
  '🧑‍🍳',
  '👩‍🍳',
  '👨‍🍳',
  '🍕',
  '🍔',
  '🥗',
  '🍣',
  '🍝',
  '🥐',
  '🧁',
  '🍷',
  '☕',
  '🌶️',
  '🥑',
  '🍋',
  '🐟',
  '🦊',
  '🐻',
  '🌻',
  '⭐',
] as const;

/** Square, in pixels: what the app makes of an uploaded picture, and what it advises. */
export const AVATAR_SIZE = 256;

/** The profile picture: '' for the initials, one of AVATAR_EMOJIS, or a small image as a data URL. */
export const AvatarZ = z.strictObject({
  avatar: z.union([
    z.literal(''),
    z.enum(AVATAR_EMOJIS),
    // A 256 px JPEG is about 20 KB; the cap leaves room without letting big files in.
    z
      .string()
      .max(200_000)
      .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/),
  ]),
});
export type Avatar = z.infer<typeof AvatarZ>;

export interface MeResponse {
  /** Set when a platform admin opened this restaurant as its owner: their email. */
  platformAdmin?: string;
  /** avatar: see AvatarZ. */
  user: { id: string; name: string; locale: string; avatar: string };
  locations: {
    id: string;
    organizationId: string;
    name: string;
    slug: string;
    /** What this user may do here. The UI hides what is not allowed; the API enforces it. */
    permissions: Permission[];
  }[];
  /** Other locations this user may work at. A shift session holds one: switching signs in there. */
  elsewhere: { id: string; name: string; slug: string }[];
}

export interface TableSummary {
  id: string;
  label: string;
  seats: number;
  shape: 'ROUND' | 'SQUARE' | 'RECT';
  /** Seats with a guest recorded in the open visit. */
  guests: number;
  allergyGuests: number;
  openAlerts: number;
  /** On the drawn floor plan, in percent. Null until the table is placed in admin. */
  position: { x: number; y: number } | null;
  /** Size on the drawing in percent of its width. Null: sized from the seats and shape. */
  size: { w: number; h: number } | null;
  /** Degrees clockwise. */
  rotation: number;
}

export interface FloorResponse {
  id: string;
  name: string;
  tables: TableSummary[];
}

/** A dish as the waiter orders it, with where it sits on the menu. */
export type MenuDish = ResolvedDish & {
  course: number;
  /** Null when the restaurant has not set one; the app then groups by course. */
  category: string | null;
  subcategory: string | null;
  /** The price as set now, for on the tile; null when the restaurant has not set one. */
  priceCents: number | null;
};

/** A drink on the till, with the allergens the owner set on it. */
export interface MenuDrink extends DrinkAllergens {
  category: string | null;
  priceCents: number | null;
}

/** A published card such as "Ontbijt", "Lunch" or "Diner", with its dishes in order. */
export interface MenuCard {
  id: string;
  name: string;
  /** "HH:MM": the card opens by itself between these times. Null: no time of its own. */
  from: string | null;
  until: string | null;
  dishIds: string[];
}

/**
 * The card that applies at this time ("HH:MM"): the first whose times hold it, a window past
 * midnight included, else the first card without times, else the first card.
 */
export function cardAt<T extends Pick<MenuCard, 'from' | 'until'>>(cards: T[], time: string) {
  const holds = ({ from, until }: T) =>
    !!from &&
    !!until &&
    (from <= until ? from <= time && time < until : time >= from || time < until);
  return cards.find(holds) ?? cards.find((c) => !c.from || !c.until) ?? cards[0];
}

export interface MenuResponse {
  /** Dish and component names in the requested locale, when translated. */
  dishes: MenuDish[];
  /** The published cards. Empty until something is published: then every dish is on one list. */
  cards: MenuCard[];
  /** Every ingredient the organization uses, for the "Other allergy" search. */
  ingredients: SearchableIngredient[];
  /** The location's quick picks and its own additions to the allergy list. */
  allergyOptions: AllergyOptions;
  /** The drinks card, on every card. Judged with assessDrink for a guest with allergies. */
  drinks: MenuDrink[];
  /** How the owner groups and orders the categories; null: the defaults. */
  layout: MenuLayout | null;
}

export interface OrderLineResponse {
  id: string;
  dishId: string;
  /** The engine's decision when the order was placed, as stored for the audit trail. */
  outcome: Outcome;
  /** Where the plate is: ordered, checked by the kitchen, at the pass, served, or sent back. */
  status: PlateStatusName;
  /** Why the kitchen sent it back. Only with status REJECTED. */
  rejectReason?: string;
  /** Why the waiter ordered it although it was "do not serve". */
  note?: string;
  /** Why the kitchen approved it although it was blocked. */
  approved?: string;
  /** What the waiter picked when ordering. */
  choices?: Choice[];
}

export type PlateStatusName =
  'ASSESSED' | 'IN_KITCHEN' | 'CHECKED' | 'PASS_CHECKED' | 'SERVED' | 'REJECTED' | 'CANCELLED';

export interface SeatResponse {
  seat: number;
  allergies: GuestAllergy[];
  noAllergy: boolean;
  orders: OrderLineResponse[];
}

export interface TableResponse {
  id: string;
  label: string;
  seats: number;
  /** Null until a waiter records something at this table. */
  visitId: string | null;
  bySeat: SeatResponse[];
  /** What the table has ordered so far, with prices; null before the first priced order. */
  bill: BillResponse | null;
}

/** A bill: equal lines added up, a line taken off is gone. Prices include btw. */
export interface BillResponse {
  id: string;
  status: 'OPEN' | 'PAID';
  lines: {
    dishId: string | null;
    name: string;
    quantity: number;
    unitCents: number;
    seat: number | null;
  }[];
  totalCents: number;
  vat: { rate: number; grossCents: number; vatCents: number; netCents: number }[];
  /** Paid against the bill so far, tips not included. */
  paidCents: number;
  payments: {
    method: 'CASH' | 'CARD';
    amountCents: number;
    tipCents: number;
    tenderedCents: number | null;
  }[];
  /** Receipt number, once paid in full. */
  number: number | null;
  closedAt: string | null;
}

/**
 * The till since the last day close (an X-report), or a closed day (a Z-report). Figures come
 * from the bills paid in that period; bills still open are only counted.
 */
export interface TillReportResponse {
  /** Journal numbers covered: from, and up to the close (null while the day is open). */
  seqFrom: number;
  seqTo: number | null;
  closedAt: string | null;
  bills: number;
  totalCents: number;
  vat: { rate: number; grossCents: number; vatCents: number; netCents: number }[];
  corrections: { count: number; cents: number };
  payments: { method: 'CASH' | 'CARD'; count: number; amountCents: number; tipCents: number }[];
  tipCents: number;
  expectedCashCents: number;
  countedCashCents: number | null;
  /** Counted minus expected: negative is cash short. */
  differenceCents: number | null;
  /** Bills not paid in full yet, and what was paid on them so far. */
  open: { bills: number; paidCents: number };
}

/** A drink rung up at a table that the bar still has to pour. */
export interface BarQueueItem {
  lineId: string;
  table: string;
  seat: number | null;
  name: string;
  quantity: number;
  createdAt: string;
}

/** After a payment: the bill as a receipt, and the table (free again once paid in full). */
export interface PaymentResponse {
  bill: BillResponse;
  table: TableResponse;
}

/** An ordered dish that needs attention. Never raised for the menu alone. */
export interface AlertResponse {
  id: string;
  kind: AlertKind;
  table: string;
  seat: number;
  dishId: string;
  dishName: string;
  result: Pick<Assessment, 'outcome' | 'modifications' | 'manualChecks'>;
  /** Set when the kitchen sent the plate back: the waiter talks to the guest. */
  rejected?: { reason: string };
  /** The signed-in person opened it. It comes back unread when it gets worse or is sent back. */
  read: boolean;
}

/** POST /locations/:id/alerts/read: mark these alerts read, or every open one without ids. */
export const AlertsReadZ = z.strictObject({ ids: z.array(IdZ).max(500).optional() });
export type AlertsRead = z.infer<typeof AlertsReadZ>;

/**
 * POST /auth/pin: one person signs in on a location's shared device for one shift, with their
 * first name and PIN. The roles of the person found decide where the app opens. The location is
 * always given: a new device first asks which restaurant it is for, so a PIN is only ever
 * compared with the PINs of that one location, never with those of every restaurant.
 */
export const PinLoginZ = z.strictObject({
  locationId: IdZ,
  name: z.string().trim().min(1).max(80),
  pin: z.string().regex(/^\d{4,6}$/),
});
export type PinLogin = z.infer<typeof PinLoginZ>;

/**
 * POST /auth/signup: the free start. A restaurant owner creates the restaurant and signs in
 * as its owner, with first name and PIN like everyone else. The email is the owner's contact.
 */
/** Version of the terms, data processing agreement and privacy statement on the site. */
export const TERMS_VERSION = '2026-12-07';

export const SignupZ = z.strictObject({
  restaurant: z.string().trim().min(2).max(120),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email()),
  pin: z.string().regex(/^\d{4,6}$/),
  /** The owner ticked "I agree": only the current version is accepted. */
  terms: z.literal(TERMS_VERSION),
});
export type Signup = z.infer<typeof SignupZ>;

export interface LoginResponse {
  token: string;
  expiresAt: string;
  me: MeResponse;
}

/** GET /auth/locations/:slug: the location a shared device signs in to. No names. */
export interface SignInLocationResponse {
  location: { id: string; name: string };
  /** False until a manager has given someone a PIN here. */
  hasStaff: boolean;
}

/**
 * POST /platform/login: the people who run PlateGuard itself, apart from every restaurant.
 * Email, password and the 6-digit code from an authenticator app; never first name and PIN.
 */
export const PlatformLoginZ = z.strictObject({
  email: z.string().trim().toLowerCase().max(200).pipe(z.email()),
  password: z.string().min(1).max(200),
  code: z.string().regex(/^\d{6}$/),
});
export type PlatformLogin = z.infer<typeof PlatformLoginZ>;

/**
 * POST /platform/reset-password: a forgotten password, reset with the authenticator code
 * (there is no mail yet). Signs in with the new password, which must be long.
 */
export const PlatformResetZ = z.strictObject({
  email: z.string().trim().toLowerCase().max(200).pipe(z.email()),
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(12).max(200),
});
export type PlatformReset = z.infer<typeof PlatformResetZ>;

/** GET /platform/me: the signed-in platform admin. */
export interface PlatformMe {
  email: string;
}

export interface PlatformLoginResponse {
  token: string;
  expiresAt: string;
  me: PlatformMe;
}

/**
 * The plans a restaurant (organization) can be on, as named on the landing page (Free, Kitchen,
 * Complete). For now only a label: nothing is limited by plan yet.
 * shortcut: a fixed list, add a plan here when it exists.
 */
export const PLANS = ['free', 'kitchen', 'full'] as const;
export const PlanZ = z.enum(PLANS);
export type Plan = z.infer<typeof PlanZ>;

/** How many locations a plan allows; null = no limit. An unknown plan counts as paid. */
export function maxLocations(plan: string): number | null {
  return plan === 'free' ? 1 : null;
}

/** PUT /platform/restaurants/:id/plan */
export const PlatformPlanZ = z.strictObject({ plan: PlanZ });

/**
 * POST /platform/restaurants: a restaurant made on request, same fields as the free start but
 * without the terms tick box: the terms are then agreed on the signed offer.
 */
export const PlatformNewRestaurantZ = SignupZ.omit({ terms: true }).extend({
  plan: PlanZ.default('free'),
});
export type PlatformNewRestaurant = z.input<typeof PlatformNewRestaurantZ>;

/** GET /platform/restaurants: one row per restaurant (organization). Names and counts, no guest data. */
export interface PlatformRestaurant {
  id: string;
  name: string;
  plan: string;
  createdAt: string;
  /** Email of the first owner, the restaurant's contact. */
  ownerEmail: string | null;
  locations: { id: string; name: string; slug: string; staff: number }[];
  /** Plates in the last 30 days, all locations together. */
  plates30: number;
  /** The last plate, at any location; null before the first. */
  lastActivity: string | null;
  /** Stopped or removed: nobody can use it. Personal data goes CLOSED_KEEP_DAYS later (purgedAt). */
  closedAt: string | null;
  purgedAt: string | null;
}

/**
 * Days a stopped restaurant keeps its data before the staff's personal data is wiped. At least
 * 30: the EU Data Act wants data retrievable for 30 days after a SaaS contract ends.
 */
export const CLOSED_KEEP_DAYS = 30;

/**
 * POST /locations/:id/admin/locations/close (owner) and /platform/restaurants/:id/close: the
 * restaurant's name typed again. The platform admin also gives a fresh authenticator code.
 */
export const CloseRestaurantZ = z.strictObject({ name: z.string().trim().min(1).max(200) });
export type CloseRestaurant = z.infer<typeof CloseRestaurantZ>;
export const PlatformCloseRestaurantZ = CloseRestaurantZ.extend({
  code: z.string().regex(/^\d{6}$/),
});
export type PlatformCloseRestaurant = z.infer<typeof PlatformCloseRestaurantZ>;

/** One week (starting Monday, UTC) of activity across all restaurants. */
export interface PlatformWeek {
  /** The Monday, as YYYY-MM-DD. */
  week: string;
  signups: number;
  plates: number;
  /** Plates whose allergy check was anything but clear. */
  warnings: number;
  overrides: number;
  incidents: number;
}

/** GET /platform/stats: counts across the whole app. Never guest data. */
export interface PlatformStats {
  restaurants: number;
  locations: number;
  byPlan: Record<string, number>;
  /** Restaurants with at least one plate in the last 7 and 30 days. */
  active7: number;
  active30: number;
  /** The last 8 weeks, oldest first; the last one is the current week so far. */
  weeks: PlatformWeek[];
  /** Incidents reported in the last 30 days, per severity. */
  incidents30: { LOW: number; MEDIUM: number; HIGH: number };
}

/** Tile colours the owner can give a group on the order screens. */
export const TILE_COLORS = ['brand', 'blue', 'amber', 'rose', 'violet', 'slate'] as const;
export type TileColor = (typeof TILE_COLORS)[number];

/**
 * PUT /locations/:id/admin/menu-layout: how the order screens group the categories. Each group
 * (for example "Food" or "Drinks") lists its categories in order, by the category names set on
 * dishes and drinks. Categories left out still show, at the end.
 */
export const MenuLayoutZ = z.strictObject({
  groups: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(60),
        color: z.enum(TILE_COLORS),
        categories: z.array(z.string().trim().min(1).max(120)).max(100),
      }),
    )
    .max(20),
});
export type MenuLayout = z.infer<typeof MenuLayoutZ>;
export type LayoutGroup = MenuLayout['groups'][number];

/** The stored layout; null when there is none or it cannot be read (the defaults apply). */
export function readMenuLayout(stored: unknown): MenuLayout | null {
  return MenuLayoutZ.safeParse(stored).data ?? null;
}

/**
 * The groups to show, each with its categories in order. Without a layout: food, then drinks,
 * categories as they come. With one: its groups in order, only categories that exist; any
 * category it leaves out goes to a last group, so nothing on the menu is ever hidden. Empty
 * groups are dropped.
 */
export function arrangeCategories(
  layout: MenuLayout | null,
  categories: { name: string; drink: boolean }[],
  names: { food: string; drinks: string; other: string },
): LayoutGroup[] {
  const all = [...new Map(categories.map((c) => [c.name, c])).values()];
  const groups: LayoutGroup[] = layout
    ? layout.groups.map((g) => ({
        ...g,
        categories: [...new Set(g.categories)].filter((c) => all.some((x) => x.name === c)),
      }))
    : [
        {
          name: names.food,
          color: 'brand',
          categories: all.filter((c) => !c.drink).map((c) => c.name),
        },
        {
          name: names.drinks,
          color: 'blue',
          categories: all.filter((c) => c.drink).map((c) => c.name),
        },
      ];
  const placed = new Set(groups.flatMap((g) => g.categories));
  const rest = all.filter((c) => !placed.has(c.name)).map((c) => c.name);
  if (rest.length) groups.push({ name: names.other, color: 'slate', categories: rest });
  return groups.filter((g) => g.categories.length > 0);
}
