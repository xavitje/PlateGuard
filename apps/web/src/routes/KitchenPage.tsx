import type { KitchenResponse, KitchenTicketResponse } from '@plateguard/contracts';
import type { AllergySubject, ChecklistItem } from '@plateguard/domain';
import { useEffect, useState } from 'react';
import { useOnline } from '../offline';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { useCan } from '../admin/hooks';
import { guestAllergenName } from '../allergens';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { useKitchen, useKitchenAction, useSession } from '../service/ServiceProvider';
import { PlatformBanner } from '../shell/TabsLayout';
import { useTourStep } from '../shell/Tour';
import { groupTickets } from './kitchen-groups';

/** On the green wall: an outline, so the ticket keeps the only filled button. */
const wallButton =
  'press inline-flex min-h-12 items-center rounded-[10px] px-5 font-semibold shadow-[inset_0_0_0_1.5px_#5f8c78] hover:bg-green-hover';
const REASONS = ['unsafe', 'missing', 'wrong'] as const;
/** The list refreshes every 5 s: three missed refreshes and the screen no longer counts as live. */
const STALE_MS = 15_000;

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Leaving and coming back shows cached tickets that look old until the refresh lands: not an outage. */
const GRACE_MS = 2_000;

/** True once `on` has held for `ms` without a break. */
function useLasting(on: boolean, ms: number) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setTimeout(() => setHeld(true), ms);
    return () => {
      clearTimeout(id);
      setHeld(false);
    };
  }, [on, ms]);
  return on && held;
}

/** Two example plates for the tour on an empty kitchen: on this screen only, never sent anywhere. */
function sampleTickets(t: TFunction, now: number): KitchenTicketResponse[] {
  const base = {
    table: '5',
    course: 0,
    orderedAt: new Date(now - 4 * 60_000).toISOString(),
    status: 'IN_KITCHEN',
    qrToken: '',
    waiterNote: null,
    override: null,
  } as const;
  return [
    {
      ...base,
      plateId: 'tour-sample-1',
      seat: 2,
      dishName: t('tour:sample.salad'),
      outcome: 'ADAPTABLE',
      block: null,
      allergies: [{ allergen: 'GLUTEN_WHEAT', severity: 'SEVERE', outcome: 'ADAPTABLE' }],
      checklist: [
        { id: 'a', kind: 'ALLERGY', subject: { allergen: 'GLUTEN_WHEAT' }, severity: 'SEVERE' },
        { id: 'b', kind: 'OMIT', componentName: t('tour:sample.croutons') },
      ],
      overridable: false,
    },
    {
      ...base,
      plateId: 'tour-sample-2',
      seat: 3,
      dishName: t('tour:sample.padThai'),
      outcome: 'DO_NOT_SERVE',
      block: 'DO_NOT_SERVE',
      allergies: [{ allergen: 'PEANUTS', severity: 'ALLERGY', outcome: 'DO_NOT_SERVE' }],
      checklist: [],
      overridable: true,
    },
  ];
}

function useClock() {
  const { t, i18n } = useTranslation();
  const time = (iso: string | number) =>
    new Date(iso).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });
  const age = (iso: string, now: number) =>
    t('kitchen:age', { min: Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000)) });
  return { time, age };
}

const courseLabel = (t: ReturnType<typeof useTranslation>['t'], course: number) =>
  course >= 1 && course <= 3
    ? t(`tables:pick.course.${course}`)
    : t('tables:pick.course.other', { course });

/**
 * Kitchen display: full screen, no tabs, in the light or dark the user chose in Profile. Each allergy plate is a ticket with every
 * risk point; the cook ticks them all before the plate may go, or sends it back to the waiter.
 * With the pass check on, a runner checks the plate again before it is served.
 */
export function KitchenPage() {
  const { t } = useTranslation();
  const { signedIn } = useSession();
  const kitchen = useKitchen();
  const step = useTourStep();
  const [selected, setSelected] = useState<string | null>(null);
  const navigate = useNavigate();
  const online = useOnline();
  const now = useNow(5_000);
  const { time } = useClock();
  // Always to Profile, never history back: a cook lands here straight from login, so "back"
  // leaves the app, and "/" sends them right back here. Profile has sign out, language and tabs.
  const exit = () => navigate('/profile');

  const real = kitchen.data;
  const sample =
    !!real && !!step?.startsWith('kitchen.') && real.queue.length + real.ready.length === 0;
  const data: KitchenResponse | undefined =
    real && sample ? { ...real, queue: sampleTickets(t, now) } : real;
  const all = data ? [...data.queue, ...data.ready] : [];
  const ticket =
    all.find((tk) => tk.plateId === selected) ??
    (step === 'kitchen.override' ? all.find((tk) => tk.overridable) : undefined) ??
    all[0];
  // Offline, a failed refresh, or a refresh that hangs: the cook must not trust what is shown.
  const lost = useLasting(
    !online ||
      kitchen.isError ||
      (kitchen.dataUpdatedAt > 0 && now - kitchen.dataUpdatedAt > STALE_MS),
    GRACE_MS,
  );
  if (!signedIn) return <Navigate to="/login" replace />;
  const same = ticket
    ? all.filter(
        (tk) =>
          tk.plateId !== ticket.plateId &&
          tk.table === ticket.table &&
          tk.seat === ticket.seat &&
          tk.dishName === ticket.dishName &&
          tk.status === ticket.status,
      ).length
    : 0;

  return (
    <>
      <div
        data-theme="kitchen"
        className="on-green min-h-dvh bg-green pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-on-green md:flex md:h-dvh md:flex-col print:hidden"
      >
        <div className="px-3 pt-3 empty:hidden sm:px-6">
          <PlatformBanner />
        </div>
        <header className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-5 md:px-7">
          <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.03em]">
            {t('kitchen:title')}
          </h1>
          <p className="text-[19px] text-on-green-soft" aria-live="polite">
            {t('kitchen:queue', { count: real?.queue.length ?? 0 })}
          </p>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {data?.passCheck && (
              <span className="text-on-green-soft">{t('kitchen:passCheckOn')}</span>
            )}
            {all.length > 0 && !sample && (
              <button type="button" onClick={() => window.print()} className={wallButton}>
                {t('kitchen:printList')}
              </button>
            )}
            <button type="button" onClick={exit} className={wallButton}>
              {t('kitchen:exit')}
            </button>
          </div>
        </header>
        {data && data.posTrouble > 0 && (
          <p
            role="alert"
            className="mx-4 mb-4 rounded-[10px] bg-[var(--pg-out-stop-bg)] px-4 py-3 text-[17px] font-semibold text-[var(--pg-out-stop)] md:mx-7"
          >
            {t('kitchen:posTrouble')}
          </p>
        )}
        {data && all.length === 0 && (
          <div className="grid flex-1 place-content-center justify-items-center gap-4 px-4 py-20 text-center">
            <span className="plate size-[220px]!" aria-hidden="true" />
            <p className="text-[32px] font-bold tracking-[-0.03em]">{t('kitchen:empty')}</p>
            <p className="text-[19px] text-on-green-soft">{t('kitchen:emptyHint')}</p>
          </div>
        )}

        {kitchen.isPending && (
          <p className="px-4 text-on-green-soft md:px-7">{t('common:loading')}</p>
        )}

        {data && all.length > 0 && (
          <div className="grid gap-5 px-4 pb-6 md:min-h-0 md:flex-1 md:grid-cols-[minmax(260px,340px)_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:gap-7 md:px-7">
            <nav
              aria-label={t('kitchen:title')}
              className="grid min-w-0 content-start gap-3.5 md:-m-1.5 md:overflow-y-auto md:p-1.5"
            >
              {/* The tour's example does not make the queue itself any less empty. */}
              {data.queue.length === 0 || sample ? (
                <p className="text-on-green-soft">{t('kitchen:empty')}</p>
              ) : null}
              {sample && (
                <p className="rounded-[10px] bg-[#e3a83b]/15 px-3.5 py-2.5 text-base shadow-[inset_0_0_0_1px_#e3a83b]">
                  {t('tour:sample.note')}
                </p>
              )}
              <TicketList
                tickets={data.queue}
                selected={ticket?.plateId}
                onSelect={setSelected}
                now={now}
              />
              {data.ready.length > 0 && (
                <>
                  <h2 className="mt-3 text-[19px] font-bold">{t('kitchen:atPass')}</h2>
                  <TicketList
                    tickets={data.ready}
                    selected={ticket?.plateId}
                    onSelect={setSelected}
                    now={now}
                  />
                </>
              )}
            </nav>

            {ticket && (
              <TicketCard
                key={ticket.plateId}
                ticket={ticket}
                passCheck={!!data?.passCheck}
                printers={data?.printers ?? 0}
                same={same}
                now={now}
                sample={sample}
              />
            )}
          </div>
        )}
        {lost && (
          <ConnectionLost
            since={kitchen.dataUpdatedAt ? time(kitchen.dataUpdatedAt) : null}
            printers={data?.printers ?? 0}
            onRetry={() => void kitchen.refetch()}
          />
        )}
      </div>
      {data && !sample && <PrintTickets tickets={all} now={now} />}
    </>
  );
}

/** Covers the whole screen: stale tickets are worse than none on an allergy display. */
function ConnectionLost({
  since,
  printers,
  onRetry,
}: {
  since: string | null;
  printers: number;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="pg-lost-title"
      className="fixed inset-0 z-50 grid place-items-center bg-[#b4141b] p-6 text-white"
    >
      <div className="grid max-w-3xl gap-5 text-center">
        <h2
          id="pg-lost-title"
          className="text-[clamp(44px,9vw,96px)] leading-none font-black tracking-[-0.03em]"
        >
          {t('kitchen:offline.title')}
        </h2>
        <p className="text-[clamp(22px,3.4vw,34px)] leading-tight font-semibold">
          {t('kitchen:offline.body')}
        </p>
        {since && (
          <p className="text-[22px] opacity-90">{t('kitchen:offline.since', { time: since })}</p>
        )}
        <p className="rounded-[16px] bg-black/25 px-5 py-4 text-[22px] leading-snug">
          {printers > 0 ? t('kitchen:offline.printer') : t('kitchen:offline.noPrinter')}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="press mx-auto min-h-16 rounded-[16px] bg-white px-8 text-[22px] font-semibold text-[#b4141b]"
        >
          {t('kitchen:offline.retry')}
        </button>
        <p className="text-base opacity-80">{t('kitchen:offline.auto')}</p>
      </div>
    </div>
  );
}

/** Only on paper (the browser's print): every open ticket, grouped as on screen, with its checks. */
function PrintTickets({ tickets, now }: { tickets: KitchenTicketResponse[]; now: number }) {
  const { t } = useTranslation();
  const { time } = useClock();
  const name = useSubjectName();
  return (
    <div className="hidden bg-white text-black print:block">
      <p className="mb-3 text-sm">{t('kitchen:printHeader', { time: time(now) })}</p>
      {groupTickets(tickets).map((g) => (
        <section key={`${g.table}-${g.course}`} className="mb-4 break-inside-avoid">
          <h2 className="border-b-2 border-black text-[18px] font-bold">
            {t('tables:table', { label: g.table })} · {courseLabel(t, g.course)}
          </h2>
          {g.lines.map(({ plates: [p, ...more] }) => (
            <div key={p.plateId} className="border-b border-black/30 py-1.5">
              <p className="text-base font-bold">
                {more.length > 0 && `${more.length + 1}× `}
                {t('tables:seat.label', { seat: p.seat })} · {p.dishName}
                {p.block && ` · ${t('kitchen:print.doNotServe').toUpperCase()}`}
              </p>
              <p className="text-sm">
                {t('kitchen:print.orderedAt', { time: time(p.orderedAt) })} ·{' '}
                {p.allergies
                  .map((a) => `${name(a)} (${t(`common:severity.${a.severity}`)})`)
                  .join(', ')}
              </p>
              <ul className="text-sm">
                {p.checklist.map((i) => (
                  <li key={i.id}>
                    ☐ <ItemLabel item={i} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

function TicketList({
  tickets,
  selected,
  onSelect,
  now,
}: {
  tickets: KitchenTicketResponse[];
  selected: string | undefined;
  onSelect: (id: string) => void;
  now: number;
}) {
  const { t } = useTranslation();
  const { time, age } = useClock();
  return (
    <div data-tour="tickets" className="grid gap-3">
      {groupTickets(tickets).map((g) => (
        <section key={`${g.table}-${g.course}`} className="grid min-w-0 gap-1.5">
          <h3 className="flex items-baseline justify-between gap-2 px-1 text-[19px] font-bold">
            <span>
              {t('tables:table', { label: g.table })}
              {g.course > 0 && (
                <span className="text-on-green-soft"> · {courseLabel(t, g.course)}</span>
              )}
            </span>
            <span className="text-base font-medium text-on-green-soft">{time(g.orderedAt)}</span>
          </h3>
          <ul className="-mx-4 flex gap-3 px-4 py-1.5 max-md:overflow-x-auto md:mx-0 md:grid md:content-start md:p-0">
            {g.lines.map(({ plates }) => {
              const tk = plates[0];
              const on = plates.some((p) => p.plateId === selected);
              return (
                <li key={tk.plateId} className="shrink-0 max-md:max-w-[88%] max-md:min-w-[62%]">
                  <button
                    onClick={() => onSelect(tk.plateId)}
                    aria-current={on}
                    className={`press grid min-h-[88px] w-full grid-cols-[minmax(0,1fr)_auto] content-center items-start gap-x-3 gap-y-1 rounded-[10px] bg-bg px-4 py-3.5 text-left text-ink ${
                      on ? 'outline-4 outline-offset-2 outline-signal' : ''
                    }`}
                  >
                    <b className="text-[18px] leading-tight font-semibold">
                      {plates.length > 1 && (
                        <span className="mr-1.5 rounded-[6px] bg-ink px-1.5 text-bg">
                          {plates.length}×
                        </span>
                      )}
                      {t('tables:seat.label', { seat: tk.seat })} · {tk.dishName}
                    </b>
                    <span className="row-span-2 text-[19px] font-bold tabular-nums">
                      {age(tk.orderedAt, now)}
                    </span>
                    <small className="text-base text-soft">
                      {t('tables:table', { label: tk.table })}
                      {tk.block && ` · ${t('kitchen:mustReject')}`}
                      {tk.status === 'CHECKED' && ` · ${t('kitchen:status.CHECKED')}`}
                      {tk.status === 'PASS_CHECKED' && ` · ${t('kitchen:status.PASS_CHECKED')}`}
                    </small>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function useSubjectName() {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  return (s: AllergySubject) =>
    s.custom ?? s.ingredient?.name ?? (s.allergen ? guestAllergenName(s.allergen, lang) : '');
}

function ItemLabel({ item }: { item: ChecklistItem }) {
  const { t } = useTranslation();
  const name = useSubjectName();
  switch (item.kind) {
    case 'ALLERGY':
      return t('kitchen:item.allergy', {
        name: name(item.subject),
        severity: t(`common:severity.${item.severity}`),
      });
    case 'OMIT':
      return t('kitchen:item.omit', { name: item.componentName });
    case 'SUBSTITUTE':
      return t('kitchen:item.substitute', { from: item.componentName, to: item.substituteName });
    case 'MANUAL':
      return item.check === 'CUSTOM'
        ? t('kitchen:manualCheck', { label: item.label })
        : t('kitchen:manualCheckTraces', { label: item.label });
    case 'TRACES':
      return t('kitchen:item.traces', { name: name(item.subject) });
  }
}

function TicketCard({
  ticket,
  passCheck,
  printers,
  same,
  now,
  sample,
}: {
  ticket: KitchenTicketResponse;
  passCheck: boolean;
  /** With a kitchen printer, the ticket can be printed again. */
  printers: number;
  /** Other open plates identical to this one: each is still checked on its own. */
  same: number;
  now: number;
  /** An example from the tour: shown as it would be, but nothing can be sent. */
  sample?: boolean;
}) {
  const { t } = useTranslation();
  const { time, age } = useClock();
  const can = useCan();
  const name = useSubjectName();
  const action = useKitchenAction();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [rejecting, setRejecting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [consent, setConsent] = useState(false);
  const [why, setWhy] = useState(ticket.waiterNote ?? '');
  const severe = ticket.allergies.filter(
    (a) => a.severity === 'SEVERE' && (a.outcome === 'DO_NOT_SERVE' || a.outcome === 'UNKNOWN'),
  );
  const [reason, setReason] = useState('');
  const [printed, setPrinted] = useState(false);
  const toCheck = ticket.status === 'ASSESSED' || ticket.status === 'IN_KITCHEN';
  const left = ticket.checklist.filter((i) => !ticked.has(i.id)).length;
  const toggle = (id: string) =>
    setTicked((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const reject = (r: string) =>
    action.mutate({ kind: 'reject', plateId: ticket.plateId, reason: r });
  const big = 'press min-h-[76px] rounded-[10px] px-5 text-[20px] font-semibold';
  const grey = `${big} bg-card shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)] hover:enabled:bg-hover disabled:opacity-50`;
  const go = `${big} bg-signal text-on-signal hover:enabled:brightness-105 disabled:cursor-not-allowed disabled:bg-line disabled:text-soft`;

  return (
    <section
      data-tour="ticket"
      aria-label={ticket.dishName}
      className="torn flex min-w-0 flex-col gap-3.5 bg-card p-[clamp(18px,2.8vw,44px)] pb-12! text-ink md:overflow-y-auto"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {sample && (
            <span className="mb-2 inline-block rounded-[10px] bg-[#e3a83b] px-2 py-0.5 text-sm font-bold tracking-[0.06em] text-[#1c1a14] uppercase">
              {t('tour:sample.badge')}
            </span>
          )}
          <p className="text-[24px] leading-tight font-bold">
            {t('tables:table', { label: ticket.table })} ·{' '}
            {t('tables:seat.label', { seat: ticket.seat })}
            {ticket.course > 0 && ` · ${courseLabel(t, ticket.course)}`}
          </p>
          <h2 className="mt-2 text-[clamp(34px,4.6vw,72px)] leading-[1.04] font-bold tracking-[-0.035em] text-balance">
            {ticket.dishName}
          </h2>
        </div>
        <OutcomeBadge outcome={ticket.outcome} />
      </div>
      <p className="text-[19px] text-soft">
        {t('kitchen:orderedAt', { time: time(ticket.orderedAt), age: age(ticket.orderedAt, now) })}
      </p>
      {same > 0 && (
        <p className="rounded-[10px] bg-line px-3.5 py-3 text-[17px] font-semibold">
          {t('kitchen:same', { count: same })}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {ticket.allergies.map((a) => (
          <span
            key={a.allergen ?? a.ingredient?.id ?? a.custom}
            className={`rounded-[10px] px-3.5 py-1.5 text-base font-semibold ${
              a.severity === 'SEVERE'
                ? 'bg-[var(--pg-out-stop-bg)] text-[var(--pg-out-stop)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--pg-out-stop)_45%,transparent)]'
                : 'bg-[var(--pg-out-warn-bg)] text-[var(--pg-out-warn)]'
            }`}
          >
            {name(a)} · {t(`common:severity.${a.severity}`)}
          </span>
        ))}
      </div>

      {ticket.waiterNote && (
        <p className="rounded-[10px] bg-line px-3.5 py-3 text-[17px]">
          {t('kitchen:waiterNote', { note: ticket.waiterNote })}
        </p>
      )}

      {ticket.override && (
        <p className="rounded-[10px] bg-[var(--pg-ok-bg)] px-3.5 py-3 text-[17px]">
          {t('kitchen:override.approved', { reason: ticket.override.reason })}
        </p>
      )}

      {ticket.block && (
        <p
          role="alert"
          className="rounded-[12px] bg-[var(--pg-out-stop-bg)] px-6 py-5 text-[clamp(20px,1.9vw,28px)] leading-snug font-semibold text-[var(--pg-out-stop)]"
        >
          {t(`kitchen:blocked.${ticket.block}`)}
        </p>
      )}

      {toCheck && ticket.checklist.length > 0 && (
        <fieldset>
          <legend className="text-soft">{t('kitchen:tickAll')}</legend>
          {/* Quick for a cook who checked the plate: still one deliberate tap on "checked" after. */}
          {left > 0 && !ticket.block && (
            <button
              type="button"
              onClick={() => setTicked(new Set(ticket.checklist.map((i) => i.id)))}
              className="press my-2 min-h-12 rounded-[10px] px-5 font-semibold shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)] hover:bg-hover"
            >
              {t('kitchen:checkAll', { count: left })}
            </button>
          )}
          {ticket.checklist.map((item) => (
            <label
              key={item.id}
              className={`flex min-h-[76px] cursor-pointer items-center gap-[18px] border-t-[1.5px] border-line px-1.5 py-3 text-[clamp(19px,1.9vw,24px)] leading-tight font-semibold ${
                ticked.has(item.id) ? 'text-soft' : ''
              }`}
            >
              <input
                type="checkbox"
                className="size-[38px] shrink-0 accent-[var(--pg-brand)]"
                checked={ticked.has(item.id)}
                onChange={() => toggle(item.id)}
              />
              <span>
                <ItemLabel item={item} />
              </span>
            </label>
          ))}
        </fieldset>
      )}

      {action.isError && (
        <p role="alert" className="text-[var(--pg-out-stop)]">
          {t('kitchen:actionError')}
        </p>
      )}

      {approving && ticket.overridable ? (
        <form
          aria-label={t('kitchen:override.title')}
          className="grid gap-2.5 rounded-[10px] border border-red/50 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (consent && why.trim())
              action.mutate(
                { kind: 'override', plateId: ticket.plateId, reason: why.trim() },
                { onSuccess: () => setApproving(false) },
              );
          }}
        >
          <p className="text-[17px] font-semibold">{t('kitchen:override.title')}</p>
          {severe.length > 0 && (
            <p
              role="alert"
              className="rounded-[10px] bg-[rgba(229,72,77,0.25)] px-3.5 py-3 text-[17px]"
            >
              {t('kitchen:override.severe', { names: severe.map((a) => name(a)).join(', ') })}
            </p>
          )}
          <label className="flex min-h-12 items-center gap-3 rounded-[10px] bg-bg px-3.5 text-[17px]">
            <input
              type="checkbox"
              className="size-6 accent-[var(--pg-brand)]"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t('kitchen:override.consent')}
          </label>
          <label className="grid gap-1.5 text-base text-soft">
            {t('kitchen:override.reason')}
            <textarea
              rows={2}
              maxLength={300}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              className="rounded-[10px] border-[1.5px] border-line-input bg-card px-3.5 py-2.5 text-[18px] text-ink"
            />
          </label>
          <div className="flex flex-wrap gap-2 [&>*]:flex-1">
            <button
              className={`${big} bg-red text-white disabled:opacity-40`}
              disabled={!consent || !why.trim() || action.isPending}
            >
              {t('kitchen:override.send')}
            </button>
            <button type="button" className={grey} onClick={() => setApproving(false)}>
              {t('kitchen:rejectCancel')}
            </button>
          </div>
        </form>
      ) : rejecting ? (
        <form
          className="grid gap-3 border-t-[1.5px] border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) reject(reason.trim());
          }}
        >
          <p className="text-[22px] font-bold">{t('kitchen:rejectWhy')}</p>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                className="press min-h-16 rounded-[10px] px-5 text-[18px] font-semibold shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)] hover:bg-hover"
                onClick={() => reject(t(`kitchen:reasons.${r}`))}
              >
                {t(`kitchen:reasons.${r}`)}
              </button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <input
              aria-label={t('kitchen:rejectOther')}
              placeholder={t('kitchen:rejectOther')}
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-16 rounded-[10px] border-[1.5px] border-line-input bg-card px-3.5 text-[18px]"
            />
            <button className={grey} disabled={!reason.trim() || action.isPending}>
              {t('kitchen:rejectSend')}
            </button>
            <button type="button" className={grey} onClick={() => setRejecting(false)}>
              {t('kitchen:rejectCancel')}
            </button>
          </div>
        </form>
      ) : (
        // A tour example: the buttons show, but nothing can be sent.
        <fieldset
          disabled={sample}
          className="mt-auto flex min-w-0 flex-wrap gap-3 pt-5 [&>*]:flex-auto"
        >
          {toCheck && !ticket.block && can('plate.check') && (
            <button
              className={go}
              disabled={left > 0 || action.isPending}
              onClick={() =>
                action.mutate({ kind: 'check', plateId: ticket.plateId, checked: [...ticked] })
              }
            >
              {left > 0 ? t('kitchen:pointsLeft', { count: left }) : t('kitchen:confirm')}
            </button>
          )}
          {ticket.status === 'CHECKED' && passCheck && can('plate.pass_check') && (
            <button
              className={go}
              disabled={action.isPending}
              onClick={() => action.mutate({ kind: 'passCheck', plateId: ticket.plateId })}
            >
              {t('kitchen:passChecked')}
            </button>
          )}
          {(ticket.status === 'PASS_CHECKED' || (ticket.status === 'CHECKED' && !passCheck)) &&
            can('plate.serve') && (
              <button
                className={go}
                disabled={action.isPending}
                onClick={() => action.mutate({ kind: 'serve', plateId: ticket.plateId })}
              >
                {t('kitchen:served')}
              </button>
            )}
          {toCheck && ticket.overridable && can('plate.override') && (
            <button data-tour="override" className={grey} onClick={() => setApproving(true)}>
              {t('kitchen:override.approve')}
            </button>
          )}
          {can('plate.reject') && (
            <button className={grey} onClick={() => setRejecting(true)}>
              {t('kitchen:reject')}
            </button>
          )}
          {printers > 0 && (
            <button
              className={grey}
              disabled={action.isPending}
              onClick={() =>
                action.mutate(
                  { kind: 'reprint', plateId: ticket.plateId },
                  { onSuccess: () => setPrinted(true) },
                )
              }
            >
              {printed ? t('kitchen:print.printed') : t('kitchen:print.again')}
            </button>
          )}
        </fieldset>
      )}
    </section>
  );
}
