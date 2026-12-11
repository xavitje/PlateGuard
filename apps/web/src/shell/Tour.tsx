import type { Outcome, Permission } from '@plateguard/domain';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { primary } from '../admin/ui';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { useMe } from '../service/ServiceProvider';

/** The tour's parts, each a list of steps; texts live in the tour namespace under part.step. */
const PARTS = {
  general: ['what', 'nav', 'outcomes', 'alerts'],
  waiter: ['seat', 'info', 'order'],
  kitchen: ['screen', 'ticket', 'override'],
  owner: ['import', 'library', 'cards', 'staff', 'floor'],
} as const;
type Part = keyof typeof PARTS;

const OUTCOMES: Outcome[] = ['DO_NOT_SERVE', 'CAUTION', 'ADAPTABLE', 'UNKNOWN', 'CLEAR'];

/** Everyone gets the general part, then one part per role their permissions show, in that order. */
export function tourSteps(permissions: readonly Permission[]): { part: Part; id: string }[] {
  const has = (p: Permission) => permissions.includes(p);
  const parts: Part[] = [
    'general',
    ...(has('order.create') ? (['waiter'] as const) : []),
    ...(has('kitchen.view') || has('plate.pass_check') ? (['kitchen'] as const) : []),
    ...(has('staff.manage') ? (['owner'] as const) : []),
  ];
  return parts.flatMap((part) => PARTS[part].map((id) => ({ part, id })));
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

/**
 * The guided tour: opens by itself the first time someone signs in on this device, and again
 * from Profile (?tour). Closing it at any step, skipped or done, counts as seen.
 */
export function Tour() {
  const { t } = useTranslation();
  const me = useMe().data;
  const [params, setParams] = useSearchParams();
  const asked = params.has('tour');
  const [closed, setClosed] = useState(false);
  const [index, setIndex] = useState(0);
  const next = useRef<HTMLButtonElement>(null);

  const userId = me?.user.id;
  const open = !!userId && (asked || (!closed && !seen(userId)));
  useEffect(() => next.current?.focus(), [open, index]);

  if (!open || !me || !userId) return null;
  const steps = tourSteps(me.locations[0]?.permissions ?? []);
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;

  const close = () => {
    markSeen(userId);
    setClosed(true);
    setIndex(0);
    if (asked) {
      params.delete('tour');
      setParams(params, { replace: true });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid items-end bg-black/40 p-3 sm:place-items-center"
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className="grid max-h-[85dvh] w-full max-w-md gap-3 overflow-y-auto rounded-[22px] bg-card p-5 shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 text-[13px] font-semibold text-soft">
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
        <h2 id="tour-title" className="text-[20px] leading-tight font-bold">
          {t(`tour:steps.${step.part}.${step.id}.title`)}
        </h2>
        <p className="text-[15px]">{t(`tour:steps.${step.part}.${step.id}.body`)}</p>
        {step.id === 'outcomes' && (
          <ul className="flex flex-wrap gap-1.5">
            {OUTCOMES.map((o) => (
              <li key={o}>
                <OutcomeBadge outcome={o} />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-1 flex items-center gap-2">
          {!last && (
            <button
              type="button"
              onClick={close}
              className="press min-h-11 px-2 text-[14.5px] font-medium text-soft"
            >
              {t('tour:skip')}
            </button>
          )}
          <span className="flex-1" />
          {index > 0 && (
            <button
              type="button"
              onClick={() => setIndex(index - 1)}
              className="press min-h-11 rounded-[10px] bg-mist px-4 text-[14.5px] font-semibold shadow-[inset_0_0_0_1px_var(--pg-line-strong)]"
            >
              {t('tour:back')}
            </button>
          )}
          <button
            ref={next}
            type="button"
            onClick={() => (last ? close() : setIndex(index + 1))}
            className={primary}
          >
            {last ? t('tour:done') : t('tour:next')}
          </button>
        </div>
      </div>
    </div>
  );
}
