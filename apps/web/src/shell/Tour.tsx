import type { FloorResponse } from '@plateguard/contracts';
import type { Outcome, Permission } from '@plateguard/domain';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { primary } from '../admin/ui';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { useLocationId, useMe, useSession } from '../service/ServiceProvider';

/**
 * One step: the screen it opens (null stays where you are; 'table' is the first table) and the
 * elements it points at, by data-tour, first one present wins. No element: the card alone.
 */
interface StepDef {
  id: string;
  path: string | null;
  target: string[];
}

const PARTS = {
  general: [
    { id: 'what', path: null, target: [] },
    { id: 'nav', path: null, target: ['nav'] },
    { id: 'outcomes', path: null, target: [] },
  ],
  waiter: [
    { id: 'seat', path: '/tables', target: ['table-allergy', 'table', 'tables-empty'] },
    { id: 'info', path: 'table', target: ['quick-allergies', 'allergies'] },
    { id: 'order', path: 'table', target: ['menu'] },
    { id: 'alerts', path: '/alerts', target: ['alerts'] },
  ],
  kitchen: [
    { id: 'screen', path: '/kitchen', target: ['tickets'] },
    { id: 'ticket', path: '/kitchen', target: ['ticket'] },
    { id: 'override', path: '/kitchen', target: ['override', 'ticket'] },
  ],
  owner: [
    { id: 'import', path: '/admin/recipes', target: ['recipes-import'] },
    { id: 'library', path: '/admin/recipes', target: ['recipes-ingredients'] },
    { id: 'cards', path: '/admin/menus', target: ['menu-cards'] },
    { id: 'staff', path: '/admin/staff', target: ['staff'] },
    { id: 'floor', path: '/admin/floor-plan', target: ['floor'] },
  ],
} satisfies Record<string, StepDef[]>;
type Part = keyof typeof PARTS;
type Step = StepDef & { part: Part };

const NOTHING: string[] = [];
const OUTCOMES: Outcome[] = ['DO_NOT_SERVE', 'CAUTION', 'ADAPTABLE', 'UNKNOWN', 'CLEAR'];

/** Everyone gets the general part, then one part per role their permissions show, in that order. */
export function tourSteps(permissions: readonly Permission[]): Step[] {
  const has = (p: Permission) => permissions.includes(p);
  const parts: Part[] = [
    'general',
    ...(has('order.create') ? (['waiter'] as const) : []),
    ...(has('kitchen.view') || has('plate.pass_check') ? (['kitchen'] as const) : []),
    ...(has('staff.manage') ? (['owner'] as const) : []),
  ];
  return parts.flatMap((part) => PARTS[part].map((s) => ({ ...s, part })));
}

const seenKey = (userId: string) => `pg.tour.${userId}`;

function seen(userId: string): boolean {
  try {
    return localStorage.getItem(seenKey(userId)) !== null;
  } catch {
    return true; // Storage blocked: don't show the tour on every reload.
  }
}

function markSeen(userId: string): void {
  try {
    localStorage.setItem(seenKey(userId), '1');
  } catch {
    // Storage blocked: nothing to remember.
  }
}

/** Started from Profile: a flag outside React, so any screen can start the tour. */
let started = false;
const listeners = new Set<() => void>();
const setStarted = (v: boolean) => {
  started = v;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const startTour = () => setStarted(true);

/** The step on screen as "part.id", so a screen can show an example while its step is up. */
let shown: string | null = null;
const show = (v: string | null) => {
  shown = v;
  listeners.forEach((l) => l());
};
export const useTourStep = () => useSyncExternalStore(subscribe, () => shown);

/** Screens inside the app; the public site, guest menu and sign-in never show the tour. */
const IN_APP = /^\/(tables|alerts|profile|admin|kitchen)(\/|$)/;

/** The first element for any of these data-tour names that is on screen (laid out). */
function findTarget(names: string[]): HTMLElement | null {
  for (const name of names)
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`))
      if (el.getClientRects().length > 0) return el;
  return null;
}

interface Target {
  rect: DOMRect | null;
  /** Laptop: the card at the bottom right, because at the top it would hide the element. */
  below: boolean;
  /** Phone: the card right next to the element, in the free space above or below it. */
  beside: CSSProperties | null;
  /** The data-tour name of the element found. */
  found?: string;
}

/**
 * Follows the step's element: its box for the ring, and where the card goes so it does not hide
 * it. Screens load after navigating and pages scroll, so it keeps looking.
 */
function useTarget(names: string[]): Target {
  const [state, setState] = useState<Target>({ rect: null, below: false, beside: null });
  useEffect(() => {
    let scrolled = false;
    const update = () => {
      const el = findTarget(names);
      if (el && !scrolled) {
        scrolled = true;
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      const rect = el ? el.getBoundingClientRect() : null;
      const card = document.getElementById('tour-card');
      let below = false;
      let beside: CSSProperties | null = null;
      if (rect && card && window.innerWidth < 640) {
        const h = window.innerHeight;
        const gap = 12;
        // Kept clear of the screen edges and the tab bar (about 90px) at the bottom.
        const maxTop = h - card.offsetHeight - 96;
        beside =
          rect.top + rect.height / 2 < h / 2
            ? { top: Math.max(8, Math.min(rect.bottom + gap, maxTop)), bottom: 'auto' }
            : {
                top: Math.max(8, Math.min(rect.top - gap - card.offsetHeight, maxTop)),
                bottom: 'auto',
              };
      } else if (rect && card) {
        const c = card.getBoundingClientRect();
        const top = parseFloat(getComputedStyle(card).getPropertyValue('--tour-top')) || 8;
        below =
          rect.top < top + c.height + 12 &&
          rect.bottom > top &&
          rect.left < c.right &&
          rect.right > c.left;
      }
      setState({ rect, below, beside, found: el?.dataset.tour });
    };
    update();
    const timer = setInterval(update, 200);
    return () => clearInterval(timer);
  }, [names]);
  return state;
}

/**
 * A ring around the step's element, in the brand's saffron (design-tokens signal) so it stands out
 * against the green. It never catches a click.
 */
function Spotlight({ rect }: { rect: DOMRect }) {
  const pad = 6;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed z-40 rounded-[14px] shadow-[0_0_0_4px_#e3a83b,0_0_0_10px_rgba(227,168,59,0.35),0_0_28px_10px_rgba(227,168,59,0.45)] transition-all duration-200 motion-safe:animate-pulse"
      style={{
        top: rect.top - pad,
        left: rect.left - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }}
    />
  );
}

/**
 * The guided tour: opens by itself the first time someone signs in on this device, and again
 * from Profile. Each step opens its screen and rings what it talks about; the app stays usable.
 * Closing it at any step, skipped or done, counts as seen.
 */
export function Tour() {
  const { t } = useTranslation();
  const { signedIn } = useSession();
  const me = useMe().data;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const loc = useLocationId();
  const asked = useSyncExternalStore(subscribe, () => started);
  const [closed, setClosed] = useState(false);
  const [index, setIndex] = useState(0);
  const next = useRef<HTMLButtonElement>(null);

  const userId = me?.user.id;
  const open =
    signedIn && !!userId && IN_APP.test(pathname) && (asked || (!closed && !seen(userId)));
  useEffect(() => next.current?.focus({ preventScroll: true }), [open, index]);
  const steps = tourSteps(me?.locations[0]?.permissions ?? []);
  const step = steps[Math.min(index, steps.length - 1)]!;
  const { rect, below, beside, found } = useTarget(open ? step.target : NOTHING);
  const stepKey = open ? `${step.part}.${step.id}` : null;
  useEffect(() => {
    show(stepKey);
    return () => show(null);
  }, [stepKey]);

  if (!open || !me || !userId) return null;
  const last = index >= steps.length - 1;

  const go = (i: number) => {
    setIndex(i);
    const path = steps[i]!.path;
    if (path === 'table') {
      // The tables screen came first and loaded the floors; prefer a table with an allergy.
      const tables = (queryClient.getQueryData<FloorResponse[]>(['floors', loc]) ?? []).flatMap(
        (f) => f.tables,
      );
      const tb = tables.find((x) => x.allergyGuests > 0) ?? tables[0];
      void navigate(tb ? `/tables/${tb.label}` : '/tables');
    } else if (path && path !== pathname) void navigate(path);
  };

  const close = () => {
    markSeen(userId);
    setClosed(true);
    setStarted(false);
    setIndex(0);
  };

  return (
    <>
      {rect && <Spotlight rect={rect} />}
      <div
        id="tour-card"
        style={beside ?? undefined}
        role="dialog"
        aria-labelledby="tour-title"
        onKeyDown={(e) => e.key === 'Escape' && close()}
        // At the top, unless it would hide what the step points at: then at the bottom.
        className={`fixed inset-x-2 z-50 grid gap-2 rounded-[18px] bg-card p-3.5 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45),0_0_0_1px_var(--pg-line-strong)] [--tour-top:8px] sm:inset-x-auto sm:right-4 sm:w-[360px] lg:right-6 lg:gap-3 lg:p-5 lg:[--tour-top:24px] ${
          below
            ? 'bottom-[calc(env(safe-area-inset-bottom)+84px)] lg:bottom-6'
            : 'top-[max(env(safe-area-inset-top),var(--tour-top))]'
        }`}
      >
        <div className="flex items-center justify-between gap-3 text-[12px] font-semibold text-soft lg:text-[13px]">
          <span className="text-brand-ink">{t(`tour:parts.${step.part}`)}</span>
          <span>{t('tour:progress', { step: index + 1, total: steps.length })}</span>
        </div>
        <div
          className="h-1 overflow-hidden rounded-full bg-mist"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={index + 1}
          aria-label={t('tour:progress', { step: index + 1, total: steps.length })}
        >
          <div
            className="h-full rounded-full bg-brand transition-[width] duration-200"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>
        <h2 id="tour-title" className="text-[16px] leading-tight font-bold lg:text-[19px]">
          {t(`tour:steps.${step.part}.${step.id}.title`)}
        </h2>
        <p className="text-[13.5px] leading-snug lg:text-[15px]">
          {/* No tables yet: the step points at the button that adds them. */}
          {t(
            `tour:steps.${step.part}.${step.id}.${found === 'tables-empty' ? 'emptyBody' : 'body'}`,
          )}
        </p>
        {step.id === 'outcomes' && (
          <ul className="flex flex-wrap gap-1.5">
            {OUTCOMES.map((o) => (
              <li key={o}>
                <OutcomeBadge outcome={o} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          {!last && (
            <button
              type="button"
              onClick={close}
              className="press min-h-10 px-1.5 text-[14px] font-medium text-soft"
            >
              {t('tour:skip')}
            </button>
          )}
          <span className="flex-1" />
          {index > 0 && (
            <button
              type="button"
              onClick={() => go(index - 1)}
              className="press min-h-10 rounded-[10px] bg-mist px-3.5 text-[14px] font-semibold shadow-[inset_0_0_0_1px_var(--pg-line-strong)]"
            >
              {t('tour:back')}
            </button>
          )}
          <button
            ref={next}
            type="button"
            onClick={() => (last ? close() : go(index + 1))}
            className={`${primary} min-h-10`}
          >
            {last ? t('tour:done') : t('tour:next')}
          </button>
        </div>
      </div>
    </>
  );
}
