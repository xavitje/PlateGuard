import type { VisitDetail, VisitEvent, VisitPlate } from '@plateguard/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { ALLERGEN_NAMES, guestAllergenName } from '../allergens';
import { PlateIncident } from '../components/IncidentReport';
import { useClient, useLocationId } from '../service/ServiceProvider';
import { PageHeader } from '../shell/TabsLayout';
import { Row, Section } from './IncidentsPage';
import { input, MasterDetail } from './ui';

const TIME_ZONE = 'Europe/Amsterdam';

/** The restaurant's calendar day (YYYY-MM-DD) of a moment. */
export const dayOf = (iso: string | Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(iso));

const time = (iso: string, locale: string) =>
  new Date(iso).toLocaleTimeString(locale, {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * Looking back at a visit, for a manager after a complaint or an incident: pick a day, open a
 * table, and see per seat the allergies, every plate as it was judged then, and who did what.
 */
export function VisitsPage() {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const loc = useLocationId();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? dayOf(new Date());
  const selected = params.get('id');
  const list = useQuery({
    queryKey: ['admin', 'visits', loc, date],
    queryFn: () => client.admin.visits(loc!, date),
    enabled: !!loc,
  });
  const rows = list.data?.visits ?? [];
  return (
    <>
      <PageHeader
        title={t('admin:visits.title')}
        description={t('admin:visits.intro')}
        actions={
          <label className="grid gap-1 text-[13px] font-medium text-soft">
            {t('admin:visits.date')}
            <input
              type="date"
              className={input}
              value={date}
              max={dayOf(new Date())}
              onChange={(e) => e.target.value && setParams({ date: e.target.value })}
            />
          </label>
        }
      />
      {list.isError && <p className="text-red">{t('common:loadError')}</p>}
      {list.isSuccess && rows.length === 0 ? (
        <p className="text-soft">{t('admin:visits.none')}</p>
      ) : (
        <MasterDetail
          items={rows.map((v) => ({
            id: v.id,
            name: t('admin:visits.table', { table: v.table }),
            meta: (
              <span className="grid shrink-0 justify-items-end text-[12.5px] font-normal text-soft">
                {v.incidents > 0 && (
                  <span className="font-semibold text-red">
                    {t('admin:visits.incidents', { count: v.incidents })}
                  </span>
                )}
                <span className="tabular-nums">
                  {time(v.openedAt, i18n.language)}–
                  {v.closedAt ? time(v.closedAt, i18n.language) : t('admin:visits.open')}
                </span>
              </span>
            ),
          }))}
          selected={selected}
          onSelect={(id) => setParams(id ? { date, id } : { date })}
          detail={
            selected ? (
              <Visit key={selected} id={selected} />
            ) : (
              <p className="text-soft">{t('admin:pick')}</p>
            )
          }
        />
      )}
    </>
  );
}

function Visit({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const client = useClient();
  const loc = useLocationId();
  const q = useQuery({
    queryKey: ['admin', 'visit', loc, id],
    queryFn: () => client.admin.visit(loc!, id),
    enabled: !!loc,
  });
  const qc = useQueryClient();
  if (q.isError) return <p className="text-red">{t('common:loadError')}</p>;
  const v = q.data;
  if (!v) return <p className="text-soft">{t('common:loading')}</p>;
  const lang = i18n.language;
  // Reporting afterwards, from the plate: also once the visit is closed and the table is free.
  const plates = v.seats.flatMap((s) =>
    s.plates.map((p) => ({ id: p.id, seat: s.seat, name: p.dishName })),
  );
  const report = (p: VisitPlate, seat: number) => (
    <PlateIncident
      label={v.table}
      seats={Math.max(...v.seats.map((s) => s.seat))}
      plate={{ id: p.id, seat, name: p.dishName }}
      plates={plates}
      onSent={() => void qc.invalidateQueries({ queryKey: ['admin', 'visit', loc, id] })}
    />
  );
  return (
    <div className="grid gap-5">
      <header>
        <h2 className="text-xl font-semibold">{t('admin:visits.table', { table: v.table })}</h2>
        <p className="text-[13.5px] text-soft tabular-nums">
          {new Date(v.openedAt).toLocaleDateString(lang, {
            dateStyle: 'medium',
            timeZone: TIME_ZONE,
          })}{' '}
          · {time(v.openedAt, lang)}–{v.closedAt ? time(v.closedAt, lang) : t('admin:visits.open')}
        </p>
      </header>
      {v.anonymized && (
        <p className="rounded-[12px] bg-mist px-3.5 py-2.5 text-[14px]">
          {t('admin:visits.anonymized')}
        </p>
      )}
      {v.incidentList.length > 0 && (
        <Section title={t('admin:visits.incidentsTitle')}>
          {v.incidentList.map((i) => (
            <Link key={i.id} to={`/admin/incidents?id=${i.id}`} className="text-[14.5px]">
              {time(i.reportedAt, lang)} ·{' '}
              {i.seat
                ? t('admin:visits.seat', { seat: i.seat })
                : t('admin:visits.table', { table: i.table })}{' '}
              · {t(`admin:incidents.kind.${i.kind}`)} · {t(`admin:incidents.status.${i.status}`)}
            </Link>
          ))}
        </Section>
      )}
      {v.seats.length === 0 && <p className="text-soft">{t('admin:visits.noSeats')}</p>}
      {v.seats.map((s) => (
        <Seat key={s.seat} seat={s} anonymized={v.anonymized} report={report} />
      ))}
    </div>
  );
}

function Seat({
  seat: s,
  anonymized,
  report,
}: {
  seat: VisitDetail['seats'][number];
  anonymized: boolean;
  report: (p: VisitPlate, seat: number) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  // One timeline for the seat: its own steps and those of its plates, in order.
  const timeline = [
    ...s.events.map((e) => ({ e, dish: null as string | null })),
    ...s.plates.flatMap((p) => p.events.map((e) => ({ e, dish: p.dishName }))),
  ].sort((a, b) => a.e.at.localeCompare(b.e.at));
  return (
    <Section title={t('admin:visits.seat', { seat: s.seat })}>
      {s.allergies.length > 0 ? (
        <Allergies list={s.allergies} />
      ) : (
        <p className="text-[14.5px] text-soft">
          {s.noAllergy
            ? t('admin:visits.noAllergy')
            : anonymized
              ? t('admin:visits.removed')
              : t('admin:visits.noAllergies')}
        </p>
      )}
      {s.plates.map((p) => (
        <Plate key={p.id} plate={p} anonymized={anonymized} report={report(p, s.seat)} />
      ))}
      {timeline.length > 0 && (
        <>
          <h4 className="mt-1 text-[13px] font-semibold text-soft">{t('admin:visits.timeline')}</h4>
          <ol className="grid gap-1.5">
            {timeline.map(({ e, dish }, i) => (
              <Step key={i} event={e} dish={dish} locale={i18n.language} />
            ))}
          </ol>
        </>
      )}
    </Section>
  );
}

function Plate({
  plate: p,
  anonymized,
  report,
}: {
  plate: VisitPlate;
  anonymized: boolean;
  report: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  const blocked = p.outcome === 'DO_NOT_SERVE';
  return (
    <div className="grid gap-1.5 rounded-[12px] border border-line p-3">
      <p className="font-semibold">
        {p.dishName}{' '}
        <span className="text-[13px] font-normal text-soft">
          · {t('admin:visits.course', { course: p.course })} · {time(p.orderedAt, i18n.language)}
        </span>
      </p>
      <Row label={t('admin:visits.field.outcome')}>
        <span className={blocked ? 'font-semibold text-red' : ''}>
          {t(`common:outcome.${p.outcome}`, { defaultValue: p.outcome })}
        </span>
      </Row>
      <Row label={t('admin:visits.field.status')}>
        {t(`admin:incidents.plateStatus.${p.status}`, { defaultValue: p.status })}
      </Row>
      {p.menuVersion !== null && (
        <Row label={t('admin:visits.field.menu')}>
          {t('admin:visits.menuVersion', { version: p.menuVersion })}
        </Row>
      )}
      <Row label={t('admin:visits.field.allergens')}>
        {p.allergens.length === 0
          ? t('admin:visits.noAllergens')
          : p.allergens
              .map(
                (a) =>
                  `${ALLERGEN_NAMES[a.code]?.[lang] ?? a.code} (${t(`card:legend.${a.mark}`)})`,
              )
              .join(' · ')}
      </Row>
      {p.modifications.length > 0 && (
        <Row label={t('admin:visits.field.modifications')}>
          {p.modifications
            .map((m) => (m.substitute ? `${m.component} → ${m.substitute}` : `− ${m.component}`))
            .join(' · ')}
        </Row>
      )}
      {(p.waiterNote || (anonymized && blocked)) && (
        <Row label={t('admin:visits.field.waiterNote')}>
          {p.waiterNote ?? <span className="text-soft">{t('admin:visits.removed')}</span>}
        </Row>
      )}
      {p.override && (
        <Row label={t('admin:visits.field.override')}>
          {p.override.reason || <span className="text-soft">{t('admin:visits.removed')}</span>}
          <span className="block text-[13px] text-soft">
            {t('admin:visits.overrideText', {
              by: p.override.by,
              time: time(p.override.at, i18n.language),
              consent: t(p.override.guestConsent ? 'admin:visits.yes' : 'admin:visits.no'),
            })}
          </span>
        </Row>
      )}
      {p.rejectReason && <Row label={t('admin:visits.field.rejectReason')}>{p.rejectReason}</Row>}
      {p.status === 'SERVED' && report}
    </div>
  );
}

function Allergies({ list }: { list: { label: string; severity: string }[] }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'nl' ? 'nl' : 'en';
  return (
    <ul className="flex flex-wrap gap-1.5">
      {list.map((a) => (
        <li key={a.label} className="rounded-full bg-mist px-2.5 py-1 text-[13.5px]">
          {guestAllergenName(a.label, lang)} ·{' '}
          {t(`common:severity.${a.severity}`, { defaultValue: a.severity })}
        </li>
      ))}
    </ul>
  );
}

function Step({
  event: e,
  dish,
  locale,
}: {
  event: VisitEvent;
  dish: string | null;
  locale: string;
}) {
  const { t } = useTranslation();
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 text-[14px]">
      <span className="text-soft tabular-nums">{time(e.at, locale)}</span>
      <span className="grid gap-1">
        <span>
          {t(`admin:incidents.event.${e.type.replaceAll('.', '_')}`, { defaultValue: e.type })}
          {dish && ` · ${dish}`}
          {e.by && <span className="text-soft"> · {e.by}</span>}
        </span>
        {e.text && <span className="text-soft">“{e.text}”</span>}
        {e.allergies && e.allergies.length > 0 && <Allergies list={e.allergies} />}
      </span>
    </li>
  );
}
