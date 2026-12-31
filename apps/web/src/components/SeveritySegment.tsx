import { SEVERITIES, type Severity } from '@plateguard/domain';
import { useTranslation } from 'react-i18next';
import { segmentItem, segmentTrack } from './segment';

/** Three-way switch per allergy. Nothing chosen means Severe, so it starts there. */
export function SeveritySegment({
  value,
  onChange,
  label,
}: {
  value: Severity;
  onChange: (s: Severity) => void;
  label: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-1">
      <div role="radiogroup" aria-label={label} className={segmentTrack}>
        {SEVERITIES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={value === s}
            onClick={() => onChange(s)}
            className={segmentItem(value === s)}
          >
            {t(`common:severity.${s}`)}
          </button>
        ))}
      </div>
      <span className="text-sm text-soft">{t(`common:severityHint.${value}`)}</span>
    </div>
  );
}
