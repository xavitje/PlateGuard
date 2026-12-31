import type { TableSummary } from '@plateguard/contracts';
import { assess, type Outcome } from '@plateguard/domain';
import { useState, useSyncExternalStore, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useFloors, useMenu, useTable } from '../service/ServiceProvider';
import { drawnSize, PLAN_AREA } from '../admin/FloorPlanCanvas';
import { useAdminSave, useCan } from '../admin/hooks';
import { button, panel, primary, SaveError } from '../admin/ui';
import { guestAllergyName } from '../allergens';
import { OutcomeBadge } from '../components/OutcomeBadge';
import { Plate } from '../components/Plate';
import { segmentItem, segmentTrack } from '../components/segment';
import { euro } from '../money';
import { PageHeader } from '../shell/TabsLayout';
import { seatSpots, tableScale } from './table-plan';

const WIDE = '(min-width: 1024px)';
/** Room for the panel beside the floor. */
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      const m = window.matchMedia?.(WIDE);
      m?.addEventListener('change', changed);
      return () => m?.removeEventListener('change', changed);
    },
    () => window.matchMedia?.(WIDE).matches ?? false,
  );

/**
 * Tables tab, per floor. A floor whose tables are all placed in admin shows as its drawing;
 * otherwise as a grid. On a laptop a tap shows the table in the panel beside it and a second tap
 * opens it; on a phone the first tap opens it.
 */
export function TablesPage() {
  const { t } = useTranslation();
  const { data: floors = [], isError, isPending } = useFloors();
  const [chosen, setFloor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const floor = floors.find((f) => f.id === chosen) ?? floors[0];
  const can = useCan();
  const wide = useWide();
  const tables = floor?.tables ?? [];
  const taken = tables.filter((tb) => tb.guests > 0).length;
  const selected = wide
    ? (tables.find((tb) => tb.id === picked) ?? tables.find((tb) => tb.guests > 0) ?? tables[0])
    : undefined;
  const drawn = tables.every((tb) => tb.position);
  const scale = drawn ? tableScale(tables, 0.74) : 1;
  const tile = (tb: TableSummary) => ({
    table: tb,
    selected: selected?.id === tb.id,
    onPick: wide ? () => setPicked(tb.id) : undefined,
  });

  return (
    <>
      <PageHeader
        title={t('tables:title')}
        actions={
          <>
            {floors.length > 1 && (
              <div role="tablist" className={`${segmentTrack} mr-auto`}>
                {floors.map((f) => (
                  <button
                    key={f.id}
                    role="tab"
                    aria-selected={floor?.id === f.id}
                    onClick={() => setFloor(f.id)}
                    className={segmentItem(floor?.id === f.id)}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            )}
            {tables.length > 0 && (
              <p className="text-soft tabular-nums">
                {t('tables:occupied', { taken, free: tables.length - taken })}
              </p>
            )}
          </>
        }
      />
      {isPending && <p className="text-soft">{t('common:loading')}</p>}
      {isError && (
        <p role="alert" className="text-red">
          {t('common:loadError')}
        </p>
      )}
      {!isPending && !isError && floors.every((f) => f.tables.length === 0) ? (
        <NoTables />
      ) : floor?.tables.length === 0 ? (
        <p className="text-soft">
          {t('tables:empty.floor')}{' '}
          {can('floorplan.edit') && (
            <Link to="/admin/floor-plan" className="font-semibold text-brand-ink">
              {t('tables:empty.floorLink')}
            </Link>
          )}
        </p>
      ) : (
        floor && (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Never higher than the window: then the floor gets narrower instead. */}
            <div className="mx-auto w-full lg:max-w-[calc((var(--app-h)-160px)*100/82)]">
              {drawn ? (
                <div
                  role="group"
                  aria-label={floor.name}
                  className="relative aspect-[4/5] w-full sm:aspect-[100/82] rounded-[16px] bg-well"
                >
                  <div className={PLAN_AREA}>
                    {tables.map((tb) => {
                      const size = drawnSize(tb);
                      return (
                        <TableTile
                          key={tb.id}
                          {...tile(tb)}
                          rotation={tb.rotation}
                          style={{
                            left: `${tb.position!.x}%`,
                            top: `${tb.position!.y}%`,
                            width: `max(${size.w * scale}%, 54px)`,
                            aspectRatio: `${size.w} / ${size.h}`,
                            transform: `translate(-50%, -50%) rotate(${tb.rotation}deg)`,
                          }}
                          className="absolute"
                        />
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3 rounded-[16px] bg-well p-4 sm:grid-cols-4">
                  {tables.map((tb) => (
                    <TableTile key={tb.id} {...tile(tb)} className="relative aspect-square" />
                  ))}
                </div>
              )}
              <p className="mt-3 text-sm text-soft">{t('tables:legend')}</p>
            </div>
            {selected && <TablePanel key={selected.id} table={selected} />}
          </div>
        )
      )}
    </>
  );
}

/** The chosen table beside the floor: who sits there, what they ordered and what it costs. */
function TablePanel({ table: tb }: { table: TableSummary }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  const table = useTable(tb.label).data;
  const menu = useMenu().data;
  const can = useCan();
  const seats = [...(table?.bySeat ?? [])].sort((a, b) => a.seat - b.seat);
  // Drinks have no plate at the seat: they come from the bill.
  const drinksAt = (seat: number) =>
    (table?.bill?.lines ?? []).flatMap(
      (l) => (l.seat === seat && menu?.drinks.find((d) => d.id === l.dishId)?.name) || [],
    );
  const bill = table?.bill;
  const to = `/tables/${tb.label}`;
  return (
    <section
      aria-label={t('tables:table', { label: tb.label })}
      className={`${panel} flex flex-col lg:h-[calc(var(--app-h)-130px)]`}
    >
      <div className="p-5">
        <h2 className="text-[22px] font-bold">{t('tables:table', { label: tb.label })}</h2>
        <p className="text-soft">
          {tb.guests > 0
            ? t('tables:guests', { count: tb.guests })
            : t('tables:seatsFree', { count: tb.seats })}
        </p>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {seats.map((s) => {
          const ordered = s.orders.flatMap((o) => {
            const dish = menu?.dishes.find((d) => d.id === o.dishId);
            return dish ? [{ o, dish }] : [];
          });
          const outcome =
            s.allergies.length > 0
              ? worst(
                  ordered
                    .filter(({ o }) => o.status !== 'SERVED')
                    .map(
                      ({ o, dish }) =>
                        assess({ dish, guest: s.allergies, choices: o.choices }).outcome,
                    ),
                )
              : undefined;
          return (
            <li key={s.seat} className="flex items-center gap-3 border-t border-line px-5 py-3">
              <Plate n={s.seat} allergy={s.allergies.length > 0} />
              <span className="min-w-0 flex-1">
                <span className="font-semibold">
                  {s.allergies.length > 0
                    ? s.allergies.map((a) => guestAllergyName(a, lang)).join(', ')
                    : t(s.noAllergy ? 'tables:noAllergy' : 'tables:notAsked')}
                </span>
                <span className="block text-sm text-soft">
                  {[...ordered.map(({ dish }) => dish.name), ...drinksAt(s.seat)].join(', ') ||
                    t('tables:nothingOrdered')}
                </span>
              </span>
              {outcome && <OutcomeBadge outcome={outcome} />}
            </li>
          );
        })}
      </ul>
      {bill && (
        <p className="flex justify-between border-t border-line px-5 py-3 text-[22px] font-bold tabular-nums">
          <span>{t('tables:bill.title')}</span>
          <span>{euro(bill.totalCents)}</span>
        </p>
      )}
      <div className="grid gap-3 border-t border-line p-5">
        <Link to={to} className={primary}>
          {t(tb.guests > 0 ? 'tables:takeOrder' : 'tables:openTable')}
        </Link>
        {bill && bill.totalCents > bill.paidCents && can('bill.pay') && (
          <Link to={`${to}?pay=1`} className={button}>
            {t('tables:pay.title')}
          </Link>
        )}
      </div>
    </section>
  );
}

const ORDER: Outcome[] = ['DO_NOT_SERVE', 'UNKNOWN', 'CAUTION', 'ADAPTABLE'];
/** The outcome a waiter must see first; nothing when every plate is clear. */
const worst = (all: Outcome[]) => ORDER.find((o) => all.includes(o));

/** No tables anywhere yet: one tap puts a basic layout in place, or set it up by hand. */
function NoTables() {
  const { t } = useTranslation();
  const can = useCan()('floorplan.edit');
  const qc = useQueryClient();
  const starter = useAdminSave((c, l) => c.starterFloors(l));
  return (
    <section data-tour="tables-empty" className={`${panel} grid max-w-xl gap-3 p-5`}>
      <h2 className="text-lg font-semibold">{t('tables:empty.title')}</h2>
      <p className="text-base text-soft">
        {can ? t('tables:empty.body') : t('tables:empty.askOwner')}
      </p>
      {can && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primary}
            disabled={starter.isPending}
            onClick={() =>
              starter.mutate([], {
                onSuccess: () => qc.invalidateQueries({ queryKey: ['floors'] }),
              })
            }
          >
            {t('tables:empty.add')}
          </button>
          <Link to="/admin/floor-plan" className={button}>
            {t('tables:empty.own')}
          </Link>
        </div>
      )}
      <SaveError error={starter.error} />
    </section>
  );
}

function TableTile({
  table: tb,
  className,
  style,
  selected,
  onPick,
  rotation = 0,
}: {
  table: TableSummary;
  className: string;
  style?: CSSProperties;
  selected: boolean;
  /** With a panel beside the floor: the first tap selects, a tap on the selected table opens it. */
  onPick?: () => void;
  /** The table is turned on the drawing; its text stays upright. */
  rotation?: number;
}) {
  const { t } = useTranslation();
  const taken = tb.guests > 0;
  const sub = taken ? t('tables:guests', { count: tb.guests }) : t('tables:free');
  return (
    <Link
      to={`/tables/${tb.label}`}
      data-tour={tb.allergyGuests > 0 ? 'table-allergy' : 'table'}
      style={style}
      aria-label={t('tables:table', { label: tb.label })}
      aria-description={[
        sub,
        tb.allergyGuests > 0 && t('tables:allergyShort', { count: tb.allergyGuests }),
        tb.openAlerts > 0 && t('tables:flag'),
      ]
        .filter(Boolean)
        .join(', ')}
      aria-current={selected || undefined}
      onClick={(e) => {
        if (!onPick || selected || e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        onPick();
      }}
      className={`@container-[size] grid place-items-center text-center no-underline ${
        tb.shape === 'ROUND' ? 'rounded-full' : 'rounded-[16px]'
      } ${
        taken
          ? 'bg-green text-on-green'
          : 'bg-[light-dark(#fbf8f1,#1b2b23)] text-soft shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)]'
      } ${selected ? 'outline-4 outline-offset-4 outline-signal' : ''} ${className}`}
    >
      {/* The floor knows how many guests have an allergy, not at which seat: those come first. */}
      {seatSpots(tb.seats, tb.shape).map(([x, y], i) => (
        <span
          key={i}
          aria-hidden="true"
          style={{ left: `${x}%`, top: `${y}%` }}
          className={`absolute size-[19cqmin] -translate-1/2 rounded-full ${
            i < tb.guests
              ? `bg-white ${i < tb.allergyGuests ? 'outline-[max(3px,3cqmin)] outline-offset-[max(1.5px,1.5cqmin)] outline-signal' : ''}`
              : taken
                ? 'shadow-[inset_0_0_0_1.5px_#5f8c78]'
                : 'shadow-[inset_0_0_0_1.5px_var(--pg-line-strong)]'
          }`}
        />
      ))}
      <span style={rotation ? { transform: `rotate(${-rotation}deg)` } : undefined}>
        <b className="block text-[max(17px,18cqmin)] leading-[1.05] font-bold tracking-[-0.02em]">
          {tb.label}
        </b>
        <small className="hidden text-[clamp(12px,10cqmin,18px)] leading-tight font-semibold @min-[90px]:block">
          {sub}
        </small>
      </span>
      {tb.openAlerts > 0 && (
        <span
          className="absolute -top-2.5 -right-2 rounded-[6px] bg-[#c62a2f] px-2 py-1 text-[13px] leading-tight font-bold whitespace-nowrap text-white"
          style={rotation ? { transform: `rotate(${-rotation}deg)` } : undefined}
        >
          {/* On a phone the word would cover the plates. */}
          <span className="@min-[90px]:hidden">!</span>
          <span className="hidden @min-[90px]:inline">{t('tables:flag')}</span>
        </span>
      )}
    </Link>
  );
}
