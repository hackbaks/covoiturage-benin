/**
 * Conversion des formulaires de paramètres vers les valeurs attendues par l'API.
 * Pures et testées : l'API valide de toute façon (bornes, types), ici on évite les envois absurdes.
 */
import { findSimpleSetting } from './settings-catalog';

const num =(v: FormDataEntryValue | null): number => Number(String(v ?? '').trim().replace(',', '.'));

export function parseEmergencyLines(text: string): { label: string; number: string }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.lastIndexOf(';');
      if (i <= 0) throw new Error(`Ligne invalide : « ${line.slice(0, 40)} ». Format attendu : Libellé ; numéro`);
      return { label: line.slice(0, i).trim(), number: line.slice(i + 1).replace(/\s/g, '') };
    });
}

export function settingValue(key: string, form: FormData): unknown {
  switch (key) {
    case 'fare':
      return { perKmXof: num(form.get('perKmXof')), minXof: num(form.get('minXof')), maxXof: num(form.get('maxXof')), capMultiplier: num(form.get('capMultiplier')) };
    case 'abuse':
      return {
        passengersPerDay: num(form.get('passengersPerDay')),
        tripsPer7d: num(form.get('tripsPer7d')),
        cancelRate: num(form.get('cancelRate')),
        cancelMinBookings: num(form.get('cancelMinBookings')),
        reporters: num(form.get('reporters')),
      };
    case 'emergency.numbers':
      return parseEmergencyLines(String(form.get('lines') ?? ''));
    case 'limits.tripsPer24h':
    case 'booking.responseHours':
      return num(form.get('value'));
    default: {
      const simple = findSimpleSetting(key);
      if (!simple) throw new Error('Paramètre inconnu');
      return simple.kind === 'boolean' ? form.get('value') === 'true' : num(form.get('value'));
    }
  }
}
