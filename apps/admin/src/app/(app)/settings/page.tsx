import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, Field, KeyValue, PageHeader } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { api, apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import type { CommissionPolicy } from '@/lib/money';
import { GROUP_ORDER, SETTING_GROUPS, SIMPLE_SETTINGS, type SimpleSetting } from '@/lib/settings-catalog';
import { saveSetting } from './actions';

export const metadata: Metadata = { title: 'Paramètres' };

interface Settings {
  fare: { perKmXof: number; minXof: number; maxXof: number; capMultiplier: number };
  'limits.tripsPer24h': number;
  'booking.responseHours': number;
  'emergency.numbers': { label: string; number: string }[];
  abuse: { passengersPerDay: number; tripsPer7d: number; cancelRate: number; cancelMinBookings: number; reporters: number };
  [key: string]: unknown;
}

/** Tout changement de paramètre est motivé et tracé dans le journal d’audit (l’API exige le motif). */
function ReasonField() {
  return (
    <label className="field">
      <span>Motif du changement (obligatoire)</span>
      <input name="reason" type="text" required minLength={5} maxLength={300} />
    </label>
  );
}

function Num({ name, label, value, step, min, max }: { name: string; label: string; value: number; step?: string; min?: number; max?: number }) {
  return (
    <Field label={label}>
      <input name={name} type="number" inputMode="decimal" step={step ?? '1'} min={min} max={max} defaultValue={value} required />
    </Field>
  );
}

function SimpleSettingForm({ def, value }: { def: SimpleSetting; value: unknown }) {
  return (
    <form action={saveSetting} className="row">
      <input type="hidden" name="key" value={def.key} />
          <ReasonField />
      {def.kind === 'boolean' ? (
        <Field label={def.label}>
          <select name="value" defaultValue={value ? 'true' : 'false'}>
            <option value="true">Oui</option>
            <option value="false">Non</option>
          </select>
        </Field>
      ) : (
        <Field label={`${def.label}${def.unit ? ` (${def.unit})` : ''}`}>
          <input name="value" type="number" inputMode="decimal" step={def.step ?? '1'} min={def.min} max={def.max} defaultValue={typeof value === 'number' ? value : undefined} required />
        </Field>
      )}
      <SubmitButton variant="primary">Enregistrer</SubmitButton>
      <p className="muted small setting-help">{def.description}</p>
    </form>
  );
}

export default async function SettingsPage() {
  const [s, config] = await Promise.all([
    apiOrThrow<Settings>(EP.settings),
    api<{ commission: CommissionPolicy; paymentsEnabled: boolean }>(EP.commissionConfig),
  ]);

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
          <ReasonField />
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
          <ReasonField />
          <Num name="value" label="Trajets publiables par 24 h (par conducteur)" value={s['limits.tripsPer24h']} min={1} max={50} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
        <form action={saveSetting} className="row" style={{ marginTop: '1rem' }}>
          <input type="hidden" name="key" value="booking.responseHours" />
          <ReasonField />
          <Num name="value" label="Délai de réponse du conducteur (heures)" value={s['booking.responseHours']} min={1} max={72} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
      </Card>

      <Card title="Seuils de détection des comportements inhabituels">
        <form action={saveSetting} className="row">
          <input type="hidden" name="key" value="abuse" />
          <ReasonField />
          <Num name="passengersPerDay" label="Passagers acceptés / 24 h" value={s.abuse.passengersPerDay} min={1} />
          <Num name="tripsPer7d" label="Trajets publiés / 7 j" value={s.abuse.tripsPer7d} min={1} />
          <Num name="cancelRate" label="Taux d’annulation (0 à 1)" value={s.abuse.cancelRate} step="0.05" min={0.05} max={1} />
          <Num name="cancelMinBookings" label="Réservations minimum avant jugement" value={s.abuse.cancelMinBookings} min={1} />
          <Num name="reporters" label="Personnes distinctes ayant signalé" value={s.abuse.reporters} min={1} />
          <SubmitButton variant="primary">Enregistrer</SubmitButton>
        </form>
      </Card>

      {GROUP_ORDER.map((group) => (
        <Card key={group} title={SETTING_GROUPS[group]}>
          <div className="stack">
            {SIMPLE_SETTINGS.filter((d) => d.group === group).map((d) => (
              <SimpleSettingForm key={d.key} def={d} value={s[d.key]} />
            ))}
          </div>
        </Card>
      ))}

      <Card title="Paiement intégré">
        <KeyValue
          items={[
            ['Paiement dans l’application', config.data?.paymentsEnabled === undefined ? '—' : config.data.paymentsEnabled ? 'Activé' : 'Désactivé'],
            ['Commission', config.data ? `${config.data.commission.value}${config.data.commission.mode === 'PERCENT' ? ' %' : ' FCFA'}, à la charge du ${config.data.commission.chargedTo === 'DRIVER' ? 'conducteur' : 'passager'}` : '—'],
          ]}
        />
        <p className="muted small">
          L’activation du paiement est fixée par la configuration du serveur (lecture seule ici). La commission, la politique d’annulation et le
          délai de reversement (<code>payouts.delayHours</code>) se règlent dans <Link href="/finance/settings" prefetch={false}>Finance → Paramètres</Link>.
        </p>
      </Card>

      <Card title="Numéros d’urgence affichés dans l’application">
        <p className="muted small">
          À vérifier auprès des autorités avant la mise en production. L’application affiche ces numéros mais n’appelle pas les secours.
          Une ligne par numéro, au format « Libellé ; numéro ».
        </p>
        <form action={saveSetting} className="stack">
          <input type="hidden" name="key" value="emergency.numbers" />
          <ReasonField />
          <textarea name="lines" rows={5} required defaultValue={s['emergency.numbers'].map((n) => `${n.label} ; ${n.number}`).join('\n')} aria-label="Numéros d’urgence" />
          <div><SubmitButton variant="primary">Enregistrer</SubmitButton></div>
        </form>
      </Card>
    </>
  );
}
