'use client';

import { useId } from 'react';
import { formatDateTime } from '@/lib/datetime';
import { fromInputValues, toInputValues } from '@/lib/wallclock';

interface DateTimeFieldProps {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  minimum?: Date;
}

/**
 * Date et heure du départ (jumeau de DateTimeField du mobile). Les heures sont des heures du Bénin (UTC+1), quel que soit le fuseau
 * du navigateur. Les sélecteurs natifs du téléphone s'ouvrent ; une saisie incomplète ou invalide est ignorée (la valeur précédente reste).
 */
export function DateTimeField({ label, value, onChange, minimum }: DateTimeFieldProps) {
  const id = useId();
  const v = toInputValues(value);
  const min = minimum ? toInputValues(minimum).date : undefined;
  return (
    <fieldset className="ui-field ui-datetime" aria-label={label}>
      <legend className="ui-field__label">{label}</legend>
      <p className="ui-datetime__value" aria-live="polite">
        {formatDateTime(value)}
      </p>
      <div className="ui-row ui-row--wrap">
        <div className="ui-field">
          <label htmlFor={`${id}-d`} className="ui-field__label">
            Jour
          </label>
          <input id={`${id}-d`} type="date" className="ui-input" value={v.date} min={min} onChange={(e) => { const next = fromInputValues(e.target.value, v.time); if (next) onChange(next); }} />
        </div>
        <div className="ui-field">
          <label htmlFor={`${id}-t`} className="ui-field__label">
            Heure
          </label>
          <input id={`${id}-t`} type="time" className="ui-input" value={v.time} onChange={(e) => { const next = fromInputValues(v.date, e.target.value); if (next) onChange(next); }} />
        </div>
      </div>
    </fieldset>
  );
}
