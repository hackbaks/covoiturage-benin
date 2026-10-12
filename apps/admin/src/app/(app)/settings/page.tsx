import type { Metadata } from 'next';
import { Card, Field, PageHeader } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { saveSetting } from './actions';

export const metadata: Metadata = { title: 'Paramètres' };

interface Settings {
  fare: { perKmXof: number; minXof: number; maxXof: number; capMultiplier: number };
  'limits.tripsPer24h': number;
  'booking.responseHours': number;
  'emergency.numbers': { label: string; number: string }[];
  abuse: { passengersPerDay: number; tripsPer7d: number; cancelRate: number; cancelMinBookings: number; reporters: number };
}

function Num({ name, label, value, step, min, max }: { name: string; label: string; value: number; step?: string; min?: number; max?: number }) {
  return (
    <Field label={label}>
      <input name={name} type="number" inputMode="decimal" step={step ?? '1'} min={min} max={max} defaultValue={value} required />
    </Field>
  );
}

export default async function SettingsPage() {
  const s = await apiOrThrow<Settings>('/admin/settings');

  return (
    <>
      <PageHeader title="Paramètres" subtitle="Réservé au super-administrateur. Chaque modification est journalisée (valeur avant / après)." />
      <p className="muted">Les changements peuvent mettre jusqu’à une minute à s’appliquer sur tous les serveurs.</p>

      <Card title="Participation aux frais">
        <p className="muted small">
          Montant recommandé = distance × tarif au km, arrondi à 50 FCFA, borné par le minimum et le maximum. Le conducteur ne peut pas dépasser le
          montant recommandé × le coefficient. Ces valeurs de départ sont à fixer après validation du cadre de partage de frais.
        </p>
        <form action={saveSetting} className="row">
          <input type="hidden" name="key" value="fare" />
          <Num name="perKmXof" label="Tarif au km (FCFA)" value={s.fare.perKmXof} min={0} max={1000} />
          <Num name="minXof" label="Minimum (FCFA)" value={s.fare.minXof} min={0} />
          <Num name="maxXof" label="Maximum (FCFA)" value={s.fare.maxXof} min={0} />
          <Num name="capMultiplier" label="Coefficient plafond" value={s.fare.capMultiplier} step="0.05" min={0.5} max={3} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
      </Card>

      <Card title="Limites et délais">
        <form action={saveSetting} className="row">
          <input type="hidden" name="key" value="limits.tripsPer24h" />
          <Num name="value" label="Trajets publiables par 24 h (par conducteur)" value={s['limits.tripsPer24h']} min={1} max={50} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
        <form action={saveSetting} className="row" style={{ marginTop: '1rem' }}>
          <input type="hidden" name="key" value="booking.responseHours" />
          <Num name="value" label="Délai de réponse du conducteur (heures)" value={s['booking.responseHours']} min={1} max={72} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
      </Card>

      <Card title="Seuils de détection des comportements inhabituels">
        <form action={saveSetting} className="row">
          <input type="hidden" name="key" value="abuse" />
          <Num name="passengersPerDay" label="Passagers acceptés / 24 h" value={s.abuse.passengersPerDay} min={1} />
          <Num name="tripsPer7d" label="Trajets publiés / 7 j" value={s.abuse.tripsPer7d} min={1} />
          <Num name="cancelRate" label="Taux d’annulation (0 à 1)" value={s.abuse.cancelRate} step="0.05" min={0.05} max={1} />
          <Num name="cancelMinBookings" label="Réservations minimum avant jugement" value={s.abuse.cancelMinBookings} min={1} />
          <Num name="reporters" label="Personnes distinctes ayant signalé" value={s.abuse.reporters} min={1} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
      </Card>

      <Card title="Numéros d’urgence affichés dans l’application">
        <p className="muted small">
          À vérifier auprès des autorités avant la mise en production. L’application affiche ces numéros mais n’appelle pas les secours.
          Une ligne par numéro, au format « Libellé ; numéro ».
        </p>
        <form action={saveSetting} className="stack">
          <input type="hidden" name="key" value="emergency.numbers" />
          <textarea name="lines" rows={5} required defaultValue={s['emergency.numbers'].map((n) => `${n.label} ; ${n.number}`).join('\n')} aria-label="Numéros d’urgence" />
          <div><SubmitButton variant="primary">Enregistrer</SubmitButton></div>
        </form>
      </Card>
    </>
  );
}
