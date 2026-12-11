import type { TableSummary } from '@plateguard/contracts';
import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFloors } from '../service/ServiceProvider';
import { drawnSize, PLAN_AREA } from '../admin/FloorPlanCanvas';
import { PageTitle } from '../shell/TabsLayout';

/**
 * Tables tab, per floor. A floor whose tables are all placed in admin shows as its drawing;
 * otherwise as a numbered grid.
 */
export function TablesPage() {
  const { t } = useTranslation();
  const { data: floors = [], isError, isPending } = useFloors();
  const [chosen, setFloor] = useState<string | null>(null);
  const floor = floors.find((f) => f.id === chosen) ?? floors[0];

  return (
    <>
      <PageTitle>{t('tables:title')}</PageTitle>
      {floors.length > 1 && (
        <div role="tablist" className="scroll-x mb-4 flex gap-6 border-b border-line">
          {floors.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={floor?.id === f.id}
              onClick={() => setFloor(f.id)}
              className={`-mb-px min-h-11 shrink-0 border-b-[3px] px-0.5 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 ${floor?.id === f.id ? 'border-brand-ink text-ink' : 'border-transparent text-soft hover:text-ink'}`}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      {isPending && <p className="mx-1.5 text-sm text-soft">{t('common:loading')}</p>}
      {isError && (
        <p role="alert" className="mx-1.5 text-sm text-red">
          {t('common:loadError')}
        </p>
      )}
      {floor && floor.tables.length > 0 && floor.tables.every((tb) => tb.position) ? (
        <div
          role="group"
          aria-label={floor.name}
          className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] bg-well bg-[radial-gradient(var(--pg-line)_1px,transparent_1px)] [background-size:20px_20px] shadow-card"
        >
          <div className={PLAN_AREA}>
            {floor.tables.map((tb) => {
              const size = drawnSize(tb);
              return (
                <TableTile
                  key={tb.id}
                  table={tb}
                  rotation={tb.rotation}
                  style={{
                    left: `${tb.position!.x}%`,
                    top: `${tb.position!.y}%`,
                    width: `max(${size.w}%, 54px)`,
                    aspectRatio: `${size.w} / ${size.h}`,
                    transform: `translate(-50%, -50%) rotate(${tb.rotation}deg)`,
                  }}
                  className={`absolute place-content-center justify-items-center p-1 text-center ${
                    tb.shape === 'ROUND' ? 'rounded-full' : 'rounded-[12px]'
                  }`}
                  compact
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {floor?.tables.map((tb) => (
            <TableTile
              key={tb.id}
              table={tb}
              className="relative min-h-[78px] content-start rounded-2xl p-2.5"
            />
          ))}
        </div>
      )}
    </>
  );
}

function TableTile({
  table: tb,
  className,
  style,
  compact,
  rotation = 0,
}: {
  table: TableSummary;
  className: string;
  style?: CSSProperties;
  /** On the drawing there is room for the number and the badges only. */
  compact?: boolean;
  /** The table is turned on the drawing; its text stays upright. */
  rotation?: number;
}) {
  const { t } = useTranslation();
  const free = tb.guests === 0;
  const pill = compact && tb.shape === 'ROUND' && tb.allergyGuests > 0;
  return (
    <Link
      to={`/tables/${tb.label}`}
      data-tour={tb.allergyGuests > 0 ? 'table-allergy' : 'table'}
      style={style}
      aria-label={t('tables:table', { label: tb.label })}
      className={`press grid gap-0.5 text-ink no-underline ${className} ${
        free
          ? 'bg-card shadow-[inset_0_0_0_1px_var(--pg-line-strong)]'
          : tb.allergyGuests > 0
            ? 'bg-brand-soft shadow-[inset_0_0_0_2px_var(--pg-brand-ink),0_8px_20px_-10px_rgba(0,0,0,0.45)]'
            : 'bg-card shadow-[inset_0_0_0_2px_var(--pg-line-strong),0_8px_20px_-10px_rgba(0,0,0,0.45)]'
      }`}
    >
      <span
        className="grid justify-items-center gap-0.5"
        style={rotation ? { transform: `rotate(${-rotation}deg)` } : undefined}
      >
        <b
          className={`font-semibold tracking-[-0.02em] ${compact ? 'text-lg leading-none' : 'text-xl'} ${free ? 'text-soft' : ''}`}
        >
          {tb.label}
        </b>
        {!compact && (
          <span className="text-xs text-soft">
            {free ? t('tables:free') : t('tables:guests', { count: tb.guests })}
          </span>
        )}
        {tb.allergyGuests > 0 && !pill && (
          <span
            className={`font-medium text-brand-ink ${compact ? 'text-[10.5px] leading-tight' : 'text-xs'}`}
          >
            {compact
              ? t('tables:allergyShort', { count: tb.allergyGuests })
              : t('tables:seat.allergyCount', { count: tb.allergyGuests })}
          </span>
        )}
      </span>
      {pill && (
        // A small round table has no room inside: the count sits on its bottom edge.
        <span
          className="absolute top-full left-1/2 rounded-full bg-brand-ink px-1.5 py-px text-[10.5px] leading-tight font-semibold whitespace-nowrap text-card"
          style={{ transform: `translate(-50%, -60%) rotate(${-rotation}deg)` }}
        >
          {t('tables:allergyShort', { count: tb.allergyGuests })}
        </span>
      )}
      {tb.openAlerts > 0 && (
        <span
          className={`absolute grid h-5 min-w-5 place-items-center rounded-full bg-red px-1.5 text-[11.5px] font-bold text-white ${
            compact ? '-top-1.5 -right-1.5' : 'top-2.5 right-2.5'
          }`}
        >
          {tb.openAlerts}
        </span>
      )}
    </Link>
  );
}
