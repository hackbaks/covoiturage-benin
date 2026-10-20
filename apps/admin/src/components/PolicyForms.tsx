'use client';

import { useState } from 'react';
import { SubmitButton } from '@/components/SubmitButton';
import { ChangeSummary, PolicyMetaFields } from '@/components/Stage8ConfigForms';
import { formatXof } from '@/lib/format';
import { describeCommission, describeTiers } from '@/lib/stage8-config-logic';
import {
  COMMISSION_MODE_LABELS, COMMISSION_PAYER_LABELS, MAX_PERCENT_COMMISSION, MAX_TIERS,
  previewAmounts, previewRefund, validateCancellationPolicy, validateCommissionPolicy,
  type CancellationPolicy, type CancellationTier, type CommissionMode, type CommissionPayer, type CommissionPolicy,
} from '@/lib/money';

type Action = (formData: FormData) => void | Promise<void>;
const toNumber = (v: string): number => (v.trim() === '' ? Number.NaN : Number(v.replace(',', '.')));

/** Exemple chiffré de l'effet d'une commission (mêmes formules que l'API). */
export function CommissionPreview({ policy, priceXof, seats }: { policy: CommissionPolicy; priceXof: number; seats: number }) {
  const error = validateCommissionPolicy(policy);
  const amounts = error ? null : previewAmounts(priceXof, seats, policy);
  if (error) return <p className="field-error" role="alert">{error}</p>;
  if (!amounts) return <p className="muted">Saisissez un prix entier et au moins une place pour voir l’aperçu.</p>;
  return (
    <div className="preview" aria-live="polite">
      <p>Exemple : {formatXof(priceXof)} × {seats} place{seats > 1 ? 's' : ''} = <strong>{formatXof(amounts.subtotalXof)}</strong></p>
      <p>Le passager paie <strong>{formatXof(amounts.passengerPaysXof)}</strong></p>
      <p>Commission de la plateforme : <strong>{formatXof(amounts.commissionXof)}</strong></p>
      <p>Le conducteur reçoit <strong>{formatXof(amounts.driverNetXof)}</strong></p>
    </div>
  );
}

export function CommissionForm({ initial, action }: { initial: CommissionPolicy; action: Action }) {
  const [mode, setMode] = useState<CommissionMode>(initial.mode);
  const [value, setValue] = useState(String(initial.value));
  const [chargedTo, setChargedTo] = useState<CommissionPayer>(initial.chargedTo);
  const [price, setPrice] = useState('2000');
  const [seats, setSeats] = useState('2');
  const policy: CommissionPolicy = { mode, value: toNumber(value), chargedTo };
  const invalid = validateCommissionPolicy(policy);

  return (
    <form action={action} className="stack">
      <div className="row">
        <label>
          Mode
          <select name="mode" value={mode} onChange={(e) => setMode(e.target.value as CommissionMode)}>
            {(Object.keys(COMMISSION_MODE_LABELS) as CommissionMode[]).map((m) => <option key={m} value={m}>{COMMISSION_MODE_LABELS[m]}</option>)}
          </select>
        </label>
        <label>
          {mode === 'PERCENT' ? 'Valeur (%)' : 'Valeur (FCFA)'}
          <input name="value" type="number" inputMode="decimal" min={0} max={mode === 'PERCENT' ? MAX_PERCENT_COMMISSION : undefined} step={mode === 'PERCENT' ? '0.5' : '1'} value={value} onChange={(e) => setValue(e.target.value)} required />
        </label>
        <label>
          Payée par
          <select name="chargedTo" value={chargedTo} onChange={(e) => setChargedTo(e.target.value as CommissionPayer)}>
            {(Object.keys(COMMISSION_PAYER_LABELS) as CommissionPayer[]).map((m) => <option key={m} value={m}>{COMMISSION_PAYER_LABELS[m]}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="row preview-inputs">
        <legend className="muted small">Aperçu sur un exemple</legend>
        <label>Prix par place (FCFA)<input type="number" min={0} step={50} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>Places<input type="number" min={1} max={8} value={seats} onChange={(e) => setSeats(e.target.value)} /></label>
      </fieldset>
      <CommissionPreview policy={policy} priceXof={toNumber(price)} seats={toNumber(seats)} />
      <ChangeSummary
        before={describeCommission(initial)}
        after={invalid ? 'saisie incomplète' : describeCommission(policy)}
        unchanged={!invalid && policy.mode === initial.mode && policy.value === initial.value && policy.chargedTo === initial.chargedTo}
      />
      <PolicyMetaFields />
      <p className="muted small">S’applique aux nouveaux paiements ; les paiements déjà encaissés gardent leur commission. {`Pourcentage plafonné à ${MAX_PERCENT_COMMISSION} %.`}</p>
      <div><SubmitButton variant="primary" confirm="Modifier la commission ? Elle s’applique aux nouveaux paiements et sera enregistrée dans le journal d’audit." >Enregistrer la commission</SubmitButton>{invalid && <span className="field-error"> {invalid}</span>}</div>
    </form>
  );
}

export function CancellationPreview({ policy, paidXof, hours }: { policy: CancellationPolicy; paidXof: number; hours: number }) {
  const error = validateCancellationPolicy(policy);
  if (error) return <p className="field-error" role="alert">{error}</p>;
  const r = previewRefund(paidXof, hours, policy);
  if (!r) return <p className="muted">Saisissez un montant et un délai pour voir l’aperçu.</p>;
  return (
    <div className="preview" aria-live="polite">
      <p>Exemple : annulation {hours} h avant le départ, {formatXof(paidXof)} payés.</p>
      <p>Pénalité : <strong>{r.penaltyPct} %</strong> = {formatXof(r.penaltyXof)}</p>
      <p>Remboursement au passager : <strong>{formatXof(r.refundXof)}</strong></p>
    </div>
  );
}

export function CancellationForm({ initial, action }: { initial: CancellationPolicy; action: Action }) {
  const [tiers, setTiers] = useState<{ minHours: string; penaltyPct: string }[]>(initial.tiers.map((t) => ({ minHours: String(t.minHours), penaltyPct: String(t.penaltyPct) })));
  const [paid, setPaid] = useState('4000');
  const [hours, setHours] = useState('5');
  const parsed: CancellationTier[] = tiers.filter((t) => t.minHours.trim() || t.penaltyPct.trim()).map((t) => ({ minHours: toNumber(t.minHours), penaltyPct: toNumber(t.penaltyPct) }));
  const policy: CancellationPolicy = { tiers: parsed };
  const update = (i: number, patch: Partial<{ minHours: string; penaltyPct: string }>) => setTiers((all) => all.map((t, k) => (k === i ? { ...t, ...patch } : t)));

  return (
    <form action={action} className="stack">
      <p className="muted small">
        Un palier s’applique quand il reste au moins la durée indiquée avant le départ. Classez-les du plus long au plus court ; le dernier commence à 0 h.
      </p>
      {tiers.map((t, i) => (
        <div className="tier-row" key={i}>
          <label>Palier {i + 1} : à partir de (heures avant le départ)<input name={`minHours-${i}`} type="number" min={0} step="any" value={t.minHours} onChange={(e) => update(i, { minHours: e.target.value })} /></label>
          <label>Pénalité (%)<input name={`penaltyPct-${i}`} type="number" min={0} max={100} step={1} value={t.penaltyPct} onChange={(e) => update(i, { penaltyPct: e.target.value })} /></label>
          {tiers.length > 1 && <button type="button" className="btn" onClick={() => setTiers((all) => all.filter((_, k) => k !== i))}>Retirer</button>}
        </div>
      ))}
      {tiers.length < MAX_TIERS && <div><button type="button" className="btn" onClick={() => setTiers((all) => [...all, { minHours: '', penaltyPct: '' }])}>Ajouter un palier</button></div>}
      <fieldset className="row preview-inputs">
        <legend className="muted small">Aperçu sur un exemple</legend>
        <label>Montant payé (FCFA)<input type="number" min={0} step={50} value={paid} onChange={(e) => setPaid(e.target.value)} /></label>
        <label>Heures avant le départ<input type="number" min={0} step="any" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
      </fieldset>
      <CancellationPreview policy={policy} paidXof={toNumber(paid)} hours={toNumber(hours)} />
      <ChangeSummary
        before={describeTiers(initial.tiers)}
        after={validateCancellationPolicy(policy) ? 'saisie incomplète' : describeTiers(parsed)}
        unchanged={!validateCancellationPolicy(policy) && describeTiers(parsed) === describeTiers(initial.tiers)}
      />
      <PolicyMetaFields />
      <p className="muted small">Un départ annulé par le conducteur donne toujours un remboursement intégral, quelle que soit cette grille.</p>
      <div><SubmitButton variant="primary" confirm="Modifier la politique d’annulation ? Elle s’applique aux prochaines annulations et sera enregistrée dans le journal d’audit.">Enregistrer la politique</SubmitButton></div>
    </form>
  );
}
