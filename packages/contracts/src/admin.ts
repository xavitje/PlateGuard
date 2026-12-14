import { z } from 'zod';
import { AllergenCodeZ, IdZ } from './common.js';

const Name = z.string().trim().min(1).max(120);
const OptionalText = z.string().trim().max(120).optional().nullable();
const Codes = z.array(AllergenCodeZ).max(40);

export const IngredientAlternativeZ = z.strictObject({
  replacementId: IdZ,
  /** Prepared separately, without cross-contact: also for a severe allergy. */
  suitableForSevere: z.boolean().default(false),
});
export type IngredientAlternative = z.infer<typeof IngredientAlternativeZ>;

/** An ingredient from a supplier. Changing its allergens without verifying again makes it unverified. */
export const IngredientInputZ = z.strictObject({
  /** English, and the fallback when there is no Dutch name. */
  name: Name,
  nameNl: OptionalText,
  synonyms: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  contains: Codes.default([]),
  mayContain: Codes.default([]),
  /**
   * Allergens the ingredient library expects (gluten in couscous) that the label check found
   * absent. Only with verified: verifying with an expected allergen neither listed nor here is refused.
   */
  absentConfirmed: Codes.default([]),
  supplier: OptionalText,
  brand: OptionalText,
  articleNumber: OptionalText,
  /** Checked against the label or spec sheet just now. Unverified ingredients make dishes UNKNOWN. */
  verified: z.boolean().default(false),
  /**
   * Alternatives in stock (gluten-free couscous), offered in every dish with this ingredient.
   * Left out: kept as they are, so a save from elsewhere never drops them.
   */
  alternatives: z.array(IngredientAlternativeZ).max(10).optional(),
});
export type IngredientInput = z.infer<typeof IngredientInputZ>;
/** What a client sends: defaults may be left out. */
export type IngredientDraft = z.input<typeof IngredientInputZ>;

export interface IngredientResponse {
  id: string;
  name: string;
  nameNl: string | null;
  synonyms: string[];
  contains: string[];
  mayContain: string[];
  absentConfirmed: string[];
  supplier: string | null;
  brand: string | null;
  articleNumber: string | null;
  verifiedAt: string | null;
  verifiedSource: string | null;
  /** Components that use it. */
  usedIn: number;
  alternatives: IngredientAlternative[];
}

/** The name in the user's language; English when there is no Dutch one. */
export const localName = (row: { name: string; nameNl?: string | null }, locale: string) =>
  (locale === 'nl' && row.nameNl) || row.name;

export const EquipmentInputZ = z.strictObject({ name: Name, allergens: Codes.default([]) });
export type EquipmentInput = z.infer<typeof EquipmentInputZ>;
/** What a client sends: defaults may be left out. */
export type EquipmentDraft = z.input<typeof EquipmentInputZ>;

export interface EquipmentResponse {
  id: string;
  name: string;
  allergens: string[];
}

/** A component (jus, fries, dressing): its ingredients, nested components, substitutes and equipment. */
export const ComponentInputZ = z.strictObject({
  name: Name,
  nameNl: OptionalText,
  omittable: z.boolean().default(false),
  premixed: z.boolean().default(false),
  suitableForSevere: z.boolean().default(false),
  ingredientIds: z.array(IdZ).max(100).default([]),
  equipmentIds: z.array(IdZ).max(20).default([]),
  childIds: z.array(IdZ).max(50).default([]),
  substitutions: z
    .array(z.strictObject({ replacementId: IdZ, suitableForSevere: z.boolean().default(false) }))
    .max(20)
    .default([]),
});
export type ComponentInput = z.infer<typeof ComponentInputZ>;
/** What a client sends: defaults may be left out. */
export type ComponentDraft = z.input<typeof ComponentInputZ>;

export interface ComponentResponse extends Required<Omit<ComponentInput, 'nameNl'>> {
  id: string;
  nameNl: string | null;
}

export const DishInputZ = z
  .strictObject({
    name: Name,
    nameNl: OptionalText,
    course: z.number().int().min(0).max(9).default(0),
    /** Where waiters find the dish: a category, optionally a subcategory under it. */
    category: OptionalText,
    subcategory: OptionalText,
    priceCents: z.number().int().min(0).max(1_000_000).nullable().default(null),
    /** Btw in the price: 9 for food and soft drinks, 21 for alcohol. */
    vatRate: z.union([z.literal(0), z.literal(9), z.literal(21)]).default(9),
    /** A drink: no recipe, so no components; its allergens are set on the drink itself. */
    drink: z.boolean().default(false),
    /** A drink's allergens (beer: gluten). Ignored for a dish, whose recipe decides. */
    contains: Codes.default([]),
    mayContain: Codes.default([]),
    /** The owner checked the drink's label. Unchecked is UNKNOWN for an allergy guest. */
    allergensChecked: z.boolean().default(false),
    /** In plate order. */
    componentIds: z.array(IdZ).max(30),
    /** Ingredients whose alternative this dish does not offer. Left out: kept as they are. */
    swapsOff: z.array(IdZ).max(100).optional(),
  })
  .refine((d) => d.drink || d.componentIds.length > 0, {
    path: ['componentIds'],
    message: 'a dish needs at least one component',
  });
export type DishInput = z.infer<typeof DishInputZ>;
/** What a client sends: defaults may be left out. */
export type DishDraft = z.input<typeof DishInputZ>;

export interface DishResponse {
  id: string;
  name: string;
  nameNl: string | null;
  course: number;
  category: string | null;
  subcategory: string | null;
  priceCents: number | null;
  vatRate: number;
  drink: boolean;
  contains: string[];
  mayContain: string[];
  allergensChecked: boolean;
  componentIds: string[];
  swapsOff: string[];
}

export const MenuItemsZ = z.strictObject({ dishIds: z.array(IdZ).max(200) });

const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const Day = z.iso.date();

/** A card (Ontbijt, Lunch, Diner): its name and, optionally, the times service opens it. */
export const MenuCardInputZ = z
  .strictObject({
    name: Name,
    from: Time.nullable().default(null),
    until: Time.nullable().default(null),
    startsOn: Day.nullable().default(null),
    endsOn: Day.nullable().default(null),
  })
  .refine((c) => !c.from === !c.until, { message: 'Both times or neither', path: ['until'] })
  .refine((c) => !c.startsOn || !c.endsOn || c.startsOn <= c.endsOn, {
    message: 'Ends before it starts',
    path: ['endsOn'],
  });
export type MenuCardInput = z.infer<typeof MenuCardInputZ>;
export type MenuCardDraft = z.input<typeof MenuCardInputZ>;

/** What "remove duplicates" did: how many it merged, and names it left for the owner. */
export interface MergeDuplicatesResponse {
  dishes: number;
  components: number;
  /** Dishes with the same name but another recipe: not merged. */
  differing: string[];
}

export interface MenuCardSummary {
  id: string;
  name: string;
  from: string | null;
  until: string | null;
  /** "YYYY-MM-DD": on the menu only on these days, for specials and weekly cards. */
  startsOn: string | null;
  endsOn: string | null;
  /** Published at least once: such a card cannot be deleted, its versions are history. */
  published: boolean;
}
export type MenuItems = z.infer<typeof MenuItemsZ>;

export interface MenuVersionSummary {
  id: string;
  version: number;
  publishedAt: string;
  dishCount: number;
}

/** A problem that publishing would put in front of guests and waiters. */
export interface PublishWarning {
  code: 'UNVERIFIED_INGREDIENT' | 'EMPTY_COMPONENT' | 'LIBRARY_ALLERGEN_MISSING';
  dishId: string;
  dishName: string;
  name: string;
  /** LIBRARY_ALLERGEN_MISSING: what the library expects that the label does not list. */
  allergens?: string[];
}

export interface MenuDraftResponse {
  menuId: string;
  name: string;
  /** The draft, in order. */
  dishIds: string[];
  /** True when the draft or any recipe on it differs from the published version. */
  changed: boolean;
  published: MenuVersionSummary | null;
  versions: MenuVersionSummary[];
  warnings: PublishWarning[];
}

export interface AllergenResponse {
  code: string;
  parent: string | null;
  name: string;
}

// ─── Floor plan ─────────────────────────────────────────────────────────────

export const FloorInputZ = z.strictObject({
  name: Name,
  /** Hidden floors (a closed terrace) disappear from service without losing their tables. */
  hidden: z.boolean().default(false),
});
export type FloorInput = z.infer<typeof FloorInputZ>;
export type FloorDraft = z.input<typeof FloorInputZ>;

export const FloorOrderZ = z.strictObject({ floorIds: z.array(IdZ).max(50) });

/** Smallest and largest table side on the drawing, in percent of its width. */
export const TABLE_SIZE = { min: 4, max: 40 } as const;

/**
 * Tables on the drawing: centres in percent of its width and height, sizes in percent of its
 * width, rotation in degrees clockwise. A size or rotation left out stays as it is; a null size
 * goes back to the size from the seats.
 */
export const FloorLayoutZ = z.strictObject({
  tables: z
    .array(
      z.strictObject({
        id: IdZ,
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        w: z.number().min(TABLE_SIZE.min).max(TABLE_SIZE.max).nullable().optional(),
        h: z.number().min(TABLE_SIZE.min).max(TABLE_SIZE.max).nullable().optional(),
        rotation: z.number().min(0).lt(360).optional(),
      }),
    )
    .min(1)
    .max(200),
});
export type FloorLayout = z.infer<typeof FloorLayoutZ>;

export const TableInputZ = z.strictObject({
  floorId: IdZ,
  /** What waiters call it, and the address in the app. Unique among the location's tables. */
  label: z.string().trim().min(1).max(12),
  seats: z.number().int().min(1).max(40),
  shape: z.enum(['ROUND', 'SQUARE', 'RECT']).default('SQUARE'),
  /** Table number in the POS, when it differs from the label. */
  externalRef: OptionalText,
  /** Removed tables stay in the history of past visits. */
  active: z.boolean().default(true),
});
export type TableInput = z.infer<typeof TableInputZ>;
export type TableDraft = z.input<typeof TableInputZ>;

export interface AdminTable {
  id: string;
  floorId: string | null;
  label: string;
  seats: number;
  shape: 'ROUND' | 'SQUARE' | 'RECT';
  externalRef: string | null;
  active: boolean;
  /** A visit is open: seats cannot drop below the highest seat in use. */
  inUse: boolean;
  /** Where the table stands on the drawing, in percent of its width and height. Null: not drawn yet. */
  position: TablePosition | null;
  /** Set by hand on the drawing, in percent of its width. Null: sized from the seats and shape. */
  size: TableSize | null;
  /** Degrees clockwise. */
  rotation: number;
}

export interface TablePosition {
  x: number;
  y: number;
}

export interface TableSize {
  w: number;
  h: number;
}

export interface AdminFloor {
  id: string;
  name: string;
  hidden: boolean;
  tables: AdminTable[];
}

// ─── Staff ─────────────────────────────────────────────────────────────────

export const RoleZ = z.enum(['OWNER', 'MANAGER', 'CHEF', 'COOK', 'WAITER', 'RUNNER', 'CASHIER']);
export const PinZ = z.string().regex(/^\d{4,6}$/);

export const StaffInputZ = z.strictObject({
  name: Name,
  /** Roles at this location. Roles that hold for every location are managed by an owner. */
  roles: z.array(RoleZ).min(1).max(6),
  pin: PinZ.optional(),
});
export type StaffInput = z.infer<typeof StaffInputZ>;
export type StaffDraft = z.input<typeof StaffInputZ>;

export const StaffPinZ = z.strictObject({ pin: PinZ });

export interface StaffMember {
  id: string;
  name: string;
  /** Roles at this location. */
  roles: z.infer<typeof RoleZ>[];
  /** Roles that hold for every location of the organization. Read only here. */
  orgRoles: z.infer<typeof RoleZ>[];
  hasPin: boolean;
  /** Five wrong PINs in a row: a manager sets a new PIN to unlock. */
  locked: boolean;
  /** Names of the other locations of the restaurant where this person has a role. */
  elsewhere: string[];
}

/** Someone who works at another location of the restaurant, but not here yet. */
export interface StaffCandidate {
  id: string;
  name: string;
  locations: string[];
}

/** Brings someone from another location here: their roles and PIN for this location. */
export const StaffLinkZ = z.strictObject({
  roles: StaffInputZ.shape.roles,
  pin: PinZ,
});
export type StaffLink = z.infer<typeof StaffLinkZ>;

// ─── Menu import ───────────────────────────────────────────────────────────

/** Photos or a PDF of an existing menu. Vercel takes at most 4.5 MB per request. */
export const MenuImportInputZ = z.strictObject({
  files: z
    .array(
      z.strictObject({
        mediaType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']),
        /** Base64, no data: prefix. */
        data: z.string().min(1).max(6_000_000),
      }),
    )
    .min(1)
    .max(10),
});
export type MenuImportInput = z.infer<typeof MenuImportInputZ>;

/** What the AI read from the menu. A proposal only: nothing is saved until the owner imports it. */
export interface ImportedDish {
  /** English; the Dutch name beside it. */
  name: string;
  nameNl?: string | null;
  category: string | null;
  priceCents: number | null;
  description: string | null;
  components: {
    name: string;
    nameNl?: string | null;
    /** Allergens are a guess from the dish name and description: always saved unverified. */
    ingredients: {
      name: string;
      nameNl?: string | null;
      contains: string[];
      mayContain: string[];
    }[];
  }[];
}

export interface MenuImportProposal {
  dishes: ImportedDish[];
}

/** A drink read from a drinks menu. A proposal only, like ImportedDish. */
export interface ImportedDrink {
  name: string;
  nameNl: string | null;
  category: string | null;
  priceCents: number | null;
  /** 21 with alcohol, 9 without. */
  vatRate: 0 | 9 | 21;
}

export interface DrinkImportProposal {
  drinks: ImportedDrink[];
}

/** The restaurant as guests and staff see it: name, address and one photo. */
export const LocationProfileZ = z.strictObject({
  name: Name,
  address: z.string().trim().max(200),
  /** A JPEG, PNG or WebP data URL, or empty for no photo. Made small in the browser first. */
  photo: z
    .string()
    .max(1_500_000)
    .regex(/^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*)?$/),
});
export type LocationProfile = z.infer<typeof LocationProfileZ>;

/** A new location of the same restaurant. copyMenuFrom: a location whose dishes and menu start as the draft here. */
export const NewLocationZ = LocationProfileZ.extend({
  copyMenuFrom: z.uuid().nullable().default(null),
});
export type NewLocation = z.input<typeof NewLocationZ>;

export interface OrgLocation {
  id: string;
  name: string;
  address: string;
  photo: string;
  /** The guest menu address, and the sign-in screen of its devices: /login?location=<slug>. */
  slug: string;
}

export interface OrgLocationsResponse {
  /** The restaurant (organization) name, typed again to stop the restaurant. */
  organization: string;
  plan: string;
  /** null = no limit on this plan. */
  maxLocations: number | null;
  locations: OrgLocation[];
}

/**
 * The waiters' allergy list at a location. Every restaurant has the built-in list (ALLERGY_OPTIONS
 * in the app). The owner picks which ones are quick picks, and adds their own to the dropdown.
 */
export const OwnAllergyOptionZ = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1).max(60),
  /** What the kitchen must avoid, matched against the recipes. Null: not in the recipes, so checked by hand. */
  allergen: AllergenCodeZ.nullable(),
});
export type OwnAllergyOption = z.infer<typeof OwnAllergyOptionZ>;

export const AllergyOptionsZ = z.strictObject({
  /** Option keys shown as quick picks, in order. Null: the app's defaults. */
  quick: z.array(z.string().min(1).max(60)).max(16).nullable(),
  own: z.array(OwnAllergyOptionZ).max(100),
});
export type AllergyOptions = z.infer<typeof AllergyOptionsZ>;

/** Reads the stored list; anything missing or unreadable falls back to the defaults. */
export function readAllergyOptions(stored: unknown): AllergyOptions {
  return AllergyOptionsZ.safeParse(stored).data ?? { quick: null, own: [] };
}
