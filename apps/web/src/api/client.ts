import type { Choice } from '@plateguard/domain';
import type {
  GuestMenuResponse,
  KitchenResponse,
  LocationProfile,
  NewLocation,
  OrgLocationsResponse,
  AllergyOptions,
  LocationSettings,
  AdminFloor,
  FloorDraft,
  FloorLayout,
  StaffDraft,
  StaffCandidate,
  StaffLink,
  StaffMember,
  TableDraft,
  AllergenResponse,
  ComponentDraft,
  ComponentResponse,
  DishDraft,
  DishResponse,
  EquipmentDraft,
  EquipmentResponse,
  IngredientDraft,
  IngredientResponse,
  MenuCardDraft,
  MenuCardSummary,
  MergeDuplicatesResponse,
  MenuDraftResponse,
  MenuImportInput,
  MenuImportProposal,
  DrinkImportProposal,
  LoginResponse,
  PinLogin,
  SignInLocationResponse,
  Signup,
  AlertResponse,
  BarQueueItem,
  BarSale,
  BillCorrection,
  BillResponse,
  PaymentInput,
  PaymentResponse,
  RevenueResponse,
  TillReportResponse,
  PrintedResponse,
  FloorResponse,
  MeResponse,
  Avatar,
  MenuLayout,
  MenuResponse,
  IncidentDetail,
  IncidentFollowUp,
  IncidentReport,
  IncidentsResponse,
  VisitDetail,
  VisitsResponse,
  DashboardResponse,
  PosAllergyButtonInput,
  PosAllergyButtonsResponse,
  PosConnectInput,
  PosEventsResponse,
  PosItemsResponse,
  PosItemsImportInput,
  PosItemsImportResponse,
  PosMappingInput,
  PosResponse,
  PosSyncResult,
  PosTestOrderInput,
  PosWebhookInput,
  PrinterAddress,
  PrinterInput,
  PrintersResponse,
  SeatUpdateInput,
  TableResponse,
} from '@plateguard/contracts';

/** The recipe database and the menu, for admin. Saves return the stored row. */
export interface AdminClient {
  allergens(location: string, locale: string): Promise<AllergenResponse[]>;
  ingredients(location: string): Promise<IngredientResponse[]>;
  saveIngredient(
    location: string,
    id: string | null,
    body: IngredientDraft,
  ): Promise<IngredientResponse>;
  /** Refused with INGREDIENT_IN_USE while a component uses it. */
  deleteIngredient(location: string, id: string): Promise<void>;
  equipment(location: string): Promise<EquipmentResponse[]>;
  saveEquipment(
    location: string,
    id: string | null,
    body: EquipmentDraft,
  ): Promise<EquipmentResponse>;
  components(location: string): Promise<ComponentResponse[]>;
  saveComponent(
    location: string,
    id: string | null,
    body: ComponentDraft,
  ): Promise<ComponentResponse>;
  dishes(location: string): Promise<DishResponse[]>;
  saveDish(location: string, id: string | null, body: DishDraft): Promise<DishResponse>;
  /** Out of Receptuur and every draft; a published card keeps it until the next publish. */
  deleteDish(location: string, id: string): Promise<void>;
  /** The cards (Ontbijt, Lunch, Diner). Without menuId, the calls below use the first card. */
  /** One of each identical dish and component, after a menu was imported twice. */
  mergeDuplicates(location: string): Promise<MergeDuplicatesResponse>;
  menus(location: string): Promise<MenuCardSummary[]>;
  createMenu(location: string, body: MenuCardDraft): Promise<MenuCardSummary[]>;
  updateMenu(location: string, menuId: string, body: MenuCardDraft): Promise<MenuCardSummary[]>;
  /** A new card with this card's dishes, such as next week's. */
  copyMenu(location: string, menuId: string, body: MenuCardDraft): Promise<MenuCardSummary[]>;
  deleteMenu(location: string, menuId: string): Promise<MenuCardSummary[]>;
  menuDraft(location: string, menuId?: string): Promise<MenuDraftResponse>;
  setMenuItems(location: string, dishIds: string[], menuId?: string): Promise<MenuDraftResponse>;
  publishMenu(location: string, menuId?: string): Promise<MenuDraftResponse>;
  /** Reads dishes from photos or a PDF of a menu. Saves nothing. */
  importMenu(location: string, body: MenuImportInput): Promise<MenuImportProposal>;
  /** Reads drinks from a photo or PDF of a drinks menu; saves nothing. */
  importDrinks(location: string, body: MenuImportInput): Promise<DrinkImportProposal>;
  /** The printable allergen card of a published menu version, as a PDF. */
  allergenCard(location: string, versionId: string, locale: string): Promise<Blob>;
  floors(location: string): Promise<AdminFloor[]>;
  saveFloor(location: string, id: string | null, body: FloorDraft): Promise<AdminFloor[]>;
  /** A ground floor and a terrace with tables, for a location without tables. */
  starterFloors(location: string): Promise<AdminFloor[]>;
  orderFloors(location: string, floorIds: string[]): Promise<AdminFloor[]>;
  layoutFloor(location: string, floorId: string, body: FloorLayout): Promise<AdminFloor[]>;
  saveTable(location: string, id: string | null, body: TableDraft): Promise<AdminFloor[]>;
  staff(location: string): Promise<StaffMember[]>;
  createStaff(location: string, body: StaffDraft): Promise<StaffMember[]>;
  updateStaff(location: string, id: string, body: Omit<StaffDraft, 'pin'>): Promise<StaffMember[]>;
  setStaffPin(location: string, id: string, pin: string): Promise<StaffMember[]>;
  removeStaff(location: string, id: string): Promise<StaffMember[]>;
  /** People of the other locations of the restaurant who do not work here yet. */
  staffCandidates(location: string): Promise<StaffCandidate[]>;
  linkStaff(location: string, id: string, body: StaffLink): Promise<StaffMember[]>;
  settings(location: string): Promise<LocationSettings>;
  saveSettings(location: string, body: LocationSettings): Promise<void>;
  /** The waiters' allergy list: quick picks and the restaurant's own additions. */
  allergyOptions(location: string): Promise<AllergyOptions>;
  saveAllergyOptions(location: string, body: AllergyOptions): Promise<AllergyOptions>;
  /** The groups and order of the categories on the order screens; no groups: the defaults. */
  saveMenuLayout(location: string, body: MenuLayout): Promise<MenuLayout | null>;
  /** The restaurant's name, address and photo. Owner only. */
  profile(location: string): Promise<LocationProfile>;
  saveProfile(location: string, body: LocationProfile): Promise<LocationProfile>;
  /** Every location of the restaurant, with the plan's limit. Owner only. */
  locations(location: string): Promise<OrgLocationsResponse>;
  createLocation(location: string, body: NewLocation): Promise<OrgLocationsResponse>;
  saveLocation(location: string, id: string, body: LocationProfile): Promise<OrgLocationsResponse>;
  /** Stops the whole restaurant (every location), with its name typed again. Owner only. */
  closeRestaurant(location: string, name: string): Promise<void>;
  /** Kitchen printers that fetch allergy tickets themselves (Star CloudPRNT). */
  printers(location: string): Promise<PrintersResponse>;
  /** Answers with the address to enter in the printer: shown once. */
  addPrinter(location: string, body: PrinterInput): Promise<PrinterAddress>;
  newPrinterKey(location: string, id: string): Promise<PrinterAddress>;
  testPrinter(location: string, id: string): Promise<void>;
  removePrinter(location: string, id: string): Promise<PrintersResponse>;
  /** The POS link (for now a Square test account). */
  pos(location: string): Promise<PosResponse>;
  connectPos(location: string, body: PosConnectInput): Promise<PosResponse>;
  posWebhook(location: string, body: PosWebhookInput): Promise<PosResponse>;
  disconnectPos(location: string): Promise<PosResponse>;
  /** The POS's items, read from the POS, with the dish each is linked to. */
  posItems(location: string): Promise<PosItemsResponse>;
  mapPosItem(location: string, body: PosMappingInput): Promise<PosItemsResponse>;
  /** An article list from a till whose items PlateGuard cannot fetch (Mplus). */
  importPosItems(location: string, body: PosItemsImportInput): Promise<PosItemsImportResponse>;
  /** Puts every published dish not yet linked into the test POS. */
  pushPosMenu(location: string): Promise<PosItemsResponse>;
  posTestOrder(location: string, body: PosTestOrderInput): Promise<PosSyncResult>;
  syncPos(location: string): Promise<PosSyncResult>;
  posEvents(location: string): Promise<PosEventsResponse>;
  /** The till's buttons and modifiers, with the allergy each one means. */
  posAllergyButtons(location: string): Promise<PosAllergyButtonsResponse>;
  setPosAllergyButton(
    location: string,
    body: PosAllergyButtonInput,
  ): Promise<PosAllergyButtonsResponse>;
  /** The management figures over the last days, per location the user may see. */
  dashboard(location: string, days: number): Promise<DashboardResponse>;
  incidents(location: string): Promise<IncidentsResponse>;
  incident(location: string, id: string): Promise<IncidentDetail>;
  followUpIncident(location: string, id: string, body: IncidentFollowUp): Promise<IncidentDetail>;
  incidentPdf(location: string, id: string, locale: string): Promise<Blob>;
  /** Looking back: the visits of one day (YYYY-MM-DD), and one visit in full. */
  visits(location: string, date: string): Promise<VisitsResponse>;
  visit(location: string, id: string): Promise<VisitDetail>;
}

/** The kitchen display and the pass. Writes answer nothing: the screen reloads its tickets. */
export interface KitchenClient {
  tickets(location: string, locale: string): Promise<KitchenResponse>;
  check(location: string, plateId: string, checked: string[], locale: string): Promise<void>;
  reject(location: string, plateId: string, reason: string): Promise<void>;
  /** Approves a blocked plate, with the guest's consent and a reason. */
  override(location: string, plateId: string, reason: string, locale: string): Promise<void>;
  passCheck(location: string, plateId: string): Promise<void>;
  serve(location: string, plateId: string): Promise<void>;
  /** The plate's allergy ticket again, on every kitchen printer. */
  reprint(location: string, plateId: string): Promise<void>;
}

/** Everything the service app reads and writes. One implementation per source. */
export interface ServiceClient {
  admin: AdminClient;
  kitchen: KitchenClient;
  signInLocation(slug: string): Promise<SignInLocationResponse>;
  loginPin(body: PinLogin): Promise<LoginResponse>;
  /** The free start: a new restaurant and its owner, signed in. */
  signup(body: Signup): Promise<LoginResponse>;
  me(): Promise<MeResponse>;
  /** Profiel: your own picture. */
  setAvatar(body: Avatar): Promise<Avatar>;
  /** Public: the published allergen menu of a location, judged for what the guest avoids. */
  guestMenu(slug: string, locale: string, avoid: string[]): Promise<GuestMenuResponse>;
  floors(location: string): Promise<FloorResponse[]>;
  menu(location: string, locale: string): Promise<MenuResponse>;
  table(location: string, label: string): Promise<TableResponse>;
  alerts(location: string, locale: string): Promise<AlertResponse[]>;
  /** Marks these alerts read for the signed-in person, or every open one without ids. */
  markAlertsRead(location: string, locale: string, ids?: string[]): Promise<AlertResponse[]>;
  saveSeat(
    location: string,
    label: string,
    seat: number,
    body: SeatUpdateInput,
  ): Promise<TableResponse>;
  order(
    location: string,
    label: string,
    seat: number,
    dishId: string,
    /** Required for a dish that is "do not serve" for this guest. */
    note?: string,
    /** What the waiter changed on the plate; the engine judges it with these. */
    choices?: Choice[],
  ): Promise<TableResponse>;
  cancelOrder(location: string, label: string, plateId: string): Promise<TableResponse>;
  /** A drink on the bill for a seat; drinks get no allergy check. */
  addDrink(location: string, label: string, seat: number, dishId: string): Promise<TableResponse>;
  /** One drink off the bill, with the reason. */
  correctBill(location: string, label: string, body: BillCorrection): Promise<TableResponse>;
  /** Part or all of the bill; paid in full, the table is free again. */
  pay(location: string, label: string, body: PaymentInput): Promise<PaymentResponse>;
  /** Drinks sold at the bar, paid at once; the answer is the receipt. */
  sellAtBar(location: string, body: BarSale): Promise<BillResponse>;
  /** Drinks rung up at tables that the bar still has to pour. */
  barQueue(location: string): Promise<BarQueueItem[]>;
  /** Marks a drink poured; the answer is what is left. */
  pour(location: string, lineId: string): Promise<BarQueueItem[]>;
  /** The till since the last day close. */
  tillReport(location: string): Promise<TillReportResponse>;
  /** Closes the day with the cash counted. */
  closeDay(location: string, countedCashCents: number): Promise<TillReportResponse>;
  /** Earlier day closes, newest first. */
  tillCloses(location: string): Promise<TillReportResponse[]>;
  /** Turnover of the days from..to, per day or month and per product. */
  revenue(location: string, q: { from: string; to: string }): Promise<RevenueResponse>;
  /** A paid bill's receipt on the receipt printer at the till. */
  printReceipt(location: string, billId: string): Promise<PrintedResponse>;
  /** Opens the cash drawer without a sale. */
  openDrawer(location: string): Promise<PrintedResponse>;
  /** The Auditfile Afrekensystemen (XML) of the days from..to. */
  auditfile(location: string, q: { from: string; to: string; vatNumber: string }): Promise<Blob>;
  /** An incident at a table; the server freezes what is known about the seat and plate. */
  reportIncident(location: string, label: string, body: IncidentReport): Promise<{ id: string }>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/**
 * The real API. Sends the shift session token from PIN login; a 401 means the session ended,
 * and onSignedOut sends the device back to the sign-in screen.
 */
export function createHttpClient(
  getToken: () => string | null,
  onSignedOut: () => void,
): ServiceClient {
  const call = async <T>(
    path: string,
    init?: { method?: string; body?: unknown; blob?: boolean },
  ) => {
    const token = getToken();
    const res = await fetch(`/api${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init?.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as {
        code?: string;
        details?: Record<string, unknown>;
      };
      if (res.status === 401 && token) onSignedOut();
      throw new ApiError(res.status, err.code ?? 'HTTP_ERROR', err.details);
    }
    if (res.status === 204) return undefined as T;
    if (init?.blob) return (await res.blob()) as T;
    return (await res.json()) as T;
  };
  const loc = (l: string) => `/locations/${encodeURIComponent(l)}`;
  const tbl = (l: string, label: string) => `${loc(l)}/tables/${encodeURIComponent(label)}`;
  const adm = (l: string, path: string) => `${loc(l)}/admin/${path}`;
  const card = (menuId?: string) => (menuId ? `?menuId=${encodeURIComponent(menuId)}` : '');
  const save = <T>(l: string, kind: string, id: string | null, body: unknown) =>
    call<T>(id ? adm(l, `${kind}/${id}`) : adm(l, kind), { method: id ? 'PUT' : 'POST', body });
  return {
    admin: {
      allergens: (l, locale) => call(adm(l, `allergens?locale=${locale}`)),
      ingredients: (l) => call(adm(l, 'ingredients')),
      saveIngredient: (l, id, body) => save(l, 'ingredients', id, body),
      deleteIngredient: (l, id) => call(adm(l, `ingredients/${id}`), { method: 'DELETE' }),
      equipment: (l) => call(adm(l, 'equipment')),
      saveEquipment: (l, id, body) => save(l, 'equipment', id, body),
      components: (l) => call(adm(l, 'components')),
      saveComponent: (l, id, body) => save(l, 'components', id, body),
      dishes: (l) => call(adm(l, 'dishes')),
      saveDish: (l, id, body) => save(l, 'dishes', id, body),
      deleteDish: (l, id) => call(adm(l, `dishes/${id}`), { method: 'DELETE' }),
      mergeDuplicates: (l) => call(adm(l, 'dishes/merge-duplicates'), { method: 'POST' }),
      menus: (l) => call(adm(l, 'menus')),
      createMenu: (l, body) => call(adm(l, 'menus'), { method: 'POST', body }),
      updateMenu: (l, m, body) => call(adm(l, `menus/${m}`), { method: 'PUT', body }),
      copyMenu: (l, m, body) => call(adm(l, `menus/${m}/copy`), { method: 'POST', body }),
      deleteMenu: (l, m) => call(adm(l, `menus/${m}`), { method: 'DELETE' }),
      menuDraft: (l, m) => call(adm(l, `menu${card(m)}`)),
      setMenuItems: (l, dishIds, m) =>
        call(adm(l, `menu/items${card(m)}`), { method: 'PUT', body: { dishIds } }),
      publishMenu: (l, m) => call(adm(l, `menu/publish${card(m)}`), { method: 'POST' }),
      importMenu: (l, body) => call(adm(l, 'menu/import'), { method: 'POST', body }),
      importDrinks: (l, body) => call(adm(l, 'menu/import-drinks'), { method: 'POST', body }),
      allergenCard: (l, id, locale) =>
        call(adm(l, `menu/versions/${id}/card.pdf?locale=${locale}`), { blob: true }),
      floors: (l) => call(adm(l, 'floors')),
      saveFloor: (l, id, body) => save(l, 'floors', id, body),
      starterFloors: (l) => call(adm(l, 'floors/starter'), { method: 'POST' }),
      orderFloors: (l, floorIds) =>
        call(adm(l, 'floors/order'), { method: 'PUT', body: { floorIds } }),
      layoutFloor: (l, id, body) => call(adm(l, `floors/${id}/layout`), { method: 'PUT', body }),
      saveTable: (l, id, body) => save(l, 'tables', id, body),
      staff: (l) => call(adm(l, 'staff')),
      createStaff: (l, body) => call(adm(l, 'staff'), { method: 'POST', body }),
      updateStaff: (l, id, body) => call(adm(l, `staff/${id}`), { method: 'PUT', body }),
      setStaffPin: (l, id, pin) =>
        call(adm(l, `staff/${id}/pin`), { method: 'PUT', body: { pin } }),
      removeStaff: (l, id) => call(adm(l, `staff/${id}`), { method: 'DELETE' }),
      staffCandidates: (l) => call(adm(l, 'staff/others')),
      linkStaff: (l, id, body) => call(adm(l, `staff/${id}/link`), { method: 'POST', body }),
      settings: (l) => call(adm(l, 'settings')),
      saveSettings: (l, body) => call(adm(l, 'settings'), { method: 'PUT', body }),
      allergyOptions: (l) => call(adm(l, 'allergy-options')),
      saveAllergyOptions: (l, body) => call(adm(l, 'allergy-options'), { method: 'PUT', body }),
      saveMenuLayout: (l, body) => call(adm(l, 'menu-layout'), { method: 'PUT', body }),
      profile: (l) => call(adm(l, 'profile')),
      saveProfile: (l, body) => call(adm(l, 'profile'), { method: 'PUT', body }),
      locations: (l) => call(adm(l, 'locations')),
      createLocation: (l, body) => call(adm(l, 'locations'), { method: 'POST', body }),
      saveLocation: (l, id, body) => call(adm(l, `locations/${id}`), { method: 'PUT', body }),
      closeRestaurant: (l, name) =>
        call(adm(l, 'locations/close'), { method: 'POST', body: { name } }),
      printers: (l) => call(adm(l, 'printers')),
      addPrinter: (l, body) => call(adm(l, 'printers'), { method: 'POST', body }),
      newPrinterKey: (l, id) => call(adm(l, `printers/${id}/key`), { method: 'POST' }),
      testPrinter: (l, id) => call(adm(l, `printers/${id}/test`), { method: 'POST' }),
      removePrinter: (l, id) => call(adm(l, `printers/${id}`), { method: 'DELETE' }),
      pos: (l) => call(adm(l, 'pos')),
      connectPos: (l, body) => call(adm(l, 'pos'), { method: 'POST', body }),
      posWebhook: (l, body) => call(adm(l, 'pos/webhook'), { method: 'PUT', body }),
      disconnectPos: (l) => call(adm(l, 'pos'), { method: 'DELETE' }),
      posItems: (l) => call(adm(l, 'pos/items')),
      mapPosItem: (l, body) => call(adm(l, 'pos/items'), { method: 'PUT', body }),
      importPosItems: (l, body) => call(adm(l, 'pos/items/import'), { method: 'POST', body }),
      pushPosMenu: (l) => call(adm(l, 'pos/items/push'), { method: 'POST' }),
      posTestOrder: (l, body) => call(adm(l, 'pos/test-order'), { method: 'POST', body }),
      syncPos: (l) => call(adm(l, 'pos/sync'), { method: 'POST' }),
      posEvents: (l) => call(adm(l, 'pos/events')),
      posAllergyButtons: (l) => call(adm(l, 'pos/allergy-buttons')),
      setPosAllergyButton: (l, body) =>
        call(adm(l, 'pos/allergy-buttons'), { method: 'PUT', body }),
      dashboard: (l, days) => call(`${loc(l)}/dashboard?days=${days}`),
      incidents: (l) => call(`${loc(l)}/incidents`),
      incident: (l, id) => call(`${loc(l)}/incidents/${id}`),
      followUpIncident: (l, id, body) => call(`${loc(l)}/incidents/${id}`, { method: 'PUT', body }),
      incidentPdf: (l, id, locale) =>
        call(`${loc(l)}/incidents/${id}/report.pdf?locale=${locale}`, { blob: true }),
      visits: (l, date) => call(`${loc(l)}/visits?date=${date}`),
      visit: (l, id) => call(`${loc(l)}/visits/${id}`),
    },
    kitchen: {
      tickets: (l, locale) => call(`${loc(l)}/kitchen?locale=${locale}`),
      check: (l, id, checked, locale) =>
        call(`${loc(l)}/plates/${id}/check?locale=${locale}`, {
          method: 'POST',
          body: { checked },
        }),
      reject: (l, id, reason) =>
        call(`${loc(l)}/plates/${id}/reject`, { method: 'POST', body: { reason } }),
      override: (l, id, reason, locale) =>
        call(`${loc(l)}/plates/${id}/override?locale=${locale}`, {
          method: 'POST',
          body: { reason, guestConsent: true },
        }),
      passCheck: (l, id) => call(`${loc(l)}/plates/${id}/pass-check`, { method: 'POST' }),
      serve: (l, id) => call(`${loc(l)}/plates/${id}/serve`, { method: 'POST' }),
      reprint: (l, id) => call(`${loc(l)}/plates/${id}/print`, { method: 'POST' }),
    },
    signInLocation: (slug) => call(`/auth/locations/${encodeURIComponent(slug)}`),
    loginPin: (body) => call('/auth/pin', { method: 'POST', body }),
    signup: (body) => call('/auth/signup', { method: 'POST', body }),
    me: () => call('/me'),
    setAvatar: (body) => call('/me/avatar', { method: 'PUT', body }),
    guestMenu: (slug, locale, avoid) =>
      call(
        `/public/locations/${encodeURIComponent(slug)}/menu?locale=${locale}&avoid=${avoid.join(',')}`,
      ),
    floors: (l) => call(`${loc(l)}/floors`),
    menu: (l, locale) => call(`${loc(l)}/menu?locale=${locale}`),
    table: (l, label) => call(tbl(l, label)),
    alerts: (l, locale) => call(`${loc(l)}/alerts?locale=${locale}`),
    markAlertsRead: (l, locale, ids) =>
      call(`${loc(l)}/alerts/read?locale=${locale}`, {
        method: 'POST',
        body: ids ? { ids } : {},
      }),
    saveSeat: (l, label, seat, body) =>
      call(`${tbl(l, label)}/seats/${seat}`, { method: 'PUT', body }),
    order: (l, label, seat, dishId, note, choices) =>
      call(`${tbl(l, label)}/seats/${seat}/orders`, {
        method: 'POST',
        body: { dishId, ...(note ? { note } : {}), ...(choices?.length ? { choices } : {}) },
      }),
    cancelOrder: (l, label, plateId) =>
      call(`${tbl(l, label)}/orders/${plateId}`, { method: 'DELETE' }),
    addDrink: (l, label, seat, dishId) =>
      call(`${tbl(l, label)}/seats/${seat}/drinks`, { method: 'POST', body: { dishId } }),
    correctBill: (l, label, body) =>
      call(`${tbl(l, label)}/bill/corrections`, { method: 'POST', body }),
    pay: (l, label, body) => call(`${tbl(l, label)}/bill/payments`, { method: 'POST', body }),
    sellAtBar: (l, body) => call(`${loc(l)}/bar/sales`, { method: 'POST', body }),
    barQueue: (l) => call(`${loc(l)}/bar/queue`),
    pour: (l, lineId) => call(`${loc(l)}/bar/queue/${lineId}/poured`, { method: 'POST' }),
    tillReport: (l) => call(`${loc(l)}/till/report`),
    closeDay: (l, countedCashCents) =>
      call(`${loc(l)}/till/close`, { method: 'POST', body: { countedCashCents } }),
    tillCloses: (l) => call(`${loc(l)}/till/closes`),
    revenue: (l, q) => call(`${loc(l)}/till/revenue?${new URLSearchParams(q).toString()}`),
    printReceipt: (l, id) => call(`${loc(l)}/bills/${id}/receipt`, { method: 'POST' }),
    openDrawer: (l) => call(`${loc(l)}/till/drawer`, { method: 'POST' }),
    auditfile: (l, q) =>
      call(`${loc(l)}/till/auditfile?${new URLSearchParams(q).toString()}`, { blob: true }),
    reportIncident: (l, label, body) =>
      call(`${tbl(l, label)}/incidents`, { method: 'POST', body }),
  };
}
