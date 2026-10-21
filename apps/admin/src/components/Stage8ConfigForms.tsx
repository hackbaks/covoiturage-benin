'use client';

import { useEffect, useRef, useState } from 'react';
import { SubmitButton } from '@/components/SubmitButton';
import { AUDIT_NOTICE } from '@/components/ConfirmDialog';
import { REASON_RULES, validateReason } from '@/lib/reason';
import type { CityRow, DocumentPolicyBody, DocumentRequirements } from '@/lib/stage8-config-api';
import {
  blocksImmediately, docLabel, documentDiff, DRIVER_DOC_TYPES, parseFareCap, previewSentence, sameCity, validateDocumentPolicy, VEHICLE_DOC_TYPES,
  type DocType, type PreviewState,
} from '@/lib/stage8-config-logic';

type Action = (formData: FormData) => void | Promise<void>;

/** Bandeau d'avertissement (teinte + texte). */
export function InlineAlert({ children }: { children: React.ReactNode }) {
  return <p className="notice" role="alert">{children}</p>;
}

/** Création d'un corridor (A5) : départ, arrivée, plafond de prix. Le corridor naît fermé ; son ouverture est une décision séparée. */
export function CorridorForm({ cities, action, countryId }: { cities: CityRow[]; action: Action; countryId: string }) {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [cap, setCap] = useState('');
  const same = sameCity(origin, destination);
  const capCheck = parseFareCap(cap);
  const needsReason = cap.trim() !== '';
  return (
    <form action={action} className="stack">
      <input type="hidden" name="countryId" value={countryId} />
      <div className="row">
        <label>
          Ville de départ
          <select name="originCityId" value={origin} onChange={(e) => setOrigin(e.target.value)} required>
            <option value="" disabled>Choisir…</option>
            {cities.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'INACTIVE' ? ' (fermée)' : ''}</option>)}
          </select>
        </label>
        <label>
          Ville d’arrivée
          <select name="destinationCityId" value={destination} onChange={(e) => setDestination(e.target.value)} required>
            <option value="" disabled>Choisir…</option>
            {cities.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'INACTIVE' ? ' (fermée)' : ''}</option>)}
          </select>
        </label>
      </div>
      {same && <InlineAlert>Le départ et l’arrivée doivent être deux villes différentes.</InlineAlert>}
      <label>
        Plafond de prix (FCFA)
        <input name="maxFareXof" type="number" inputMode="numeric" min={0} max={1_000_000} step={1} value={cap} onChange={(e) => setCap(e.target.value)} aria-describedby="cap-help" aria-invalid={capCheck.error ? true : undefined} />
        <span id="cap-help" className="muted small">Laisser vide = pas de plafond sur cet axe. Appliqué seulement si le plafond du pays est activé.</span>
      </label>
      {capCheck.error && <p className="field-error" role="alert">{capCheck.error}</p>}
      {needsReason && (
        <label>
          Motif du plafond (obligatoire)
          <input name="reason" type="text" required minLength={REASON_RULES.review.min} maxLength={REASON_RULES.review.max} />
        </label>
      )}
      <p className="muted small">Le corridor est créé fermé : vous pourrez l’ouvrir ensuite, avec un motif. {AUDIT_NOTICE}</p>
      <div className="row">
        <SubmitButton variant="primary">Créer le corridor</SubmitButton>
      </div>
    </form>
  );
}

function Check({ name, value, label, checked, onChange }: { name: string; value: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline">
      <input type="checkbox" name={name} value={value} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** Compteur de conducteurs et véhicules bloqués : chargement, erreur (avec relance) ou résultat. */
export function BlockedPreviewCounter({ state, onRetry }: { state: PreviewState; onRetry?: () => void }) {
  if (state.status === 'idle') return null;
  return (
    <div className="stack" aria-live="polite" data-testid="blocked-preview">
      {state.status === 'loading' && <p className="muted" role="status">Calcul du nombre de conducteurs et de véhicules concernés…</p>}
      {state.status === 'error' && (
        <p className="field-error" role="alert">
          Le nombre de conducteurs et de véhicules concernés n’a pas pu être calculé : {state.message}{' '}
          {onRetry && <button type="button" className="btn" onClick={onRetry}>Réessayer</button>}
        </p>
      )}
      {state.status === 'ok' && <p><strong>{previewSentence(state.blockedDrivers, state.blockedVehicles)}</strong></p>}
    </div>
  );
}

const toggle = (list: string[], v: string, on: boolean) => (on ? (list.includes(v) ? list : [...list, v]) : list.filter((x) => x !== v));

/**
 * Pièces exigées d'un pays (A7). La publication ouvre une confirmation avec motif.
 * Le nombre de conducteurs et de véhicules qui seraient bloqués vient du serveur (`preview`, sans effet de bord),
 * recalculé à chaque changement de sélection.
 */
export function DocumentRequirementsEditor({ current, action, countryId, preview, initialPreview }: {
  current: DocumentRequirements | null;
  action: Action;
  countryId: string;
  preview?: (countryId: string, body: DocumentPolicyBody) => Promise<PreviewState>;
  /** État de départ du compteur (tests). */
  initialPreview?: PreviewState;
}) {
  const [driver, setDriver] = useState<string[]>(current?.driver ?? []);
  const [vehicle, setVehicle] = useState<string[]>(current?.vehicle ?? []);
  const [expiry, setExpiry] = useState<string[]>(current?.expiryRequired ?? []);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reason = useRef<HTMLTextAreaElement>(null);
  const version = current?.version ?? 0;
  const next: DocumentRequirements = { version: version + 1, driver, vehicle, expiryRequired: expiry.filter((t) => driver.includes(t) || vehicle.includes(t)) };
  const diff = documentDiff(current, next);
  const unchanged = !diff.added.length && !diff.removed.length && !diff.expiryAdded.length && !diff.expiryRemoved.length;
  const problem = validateDocumentPolicy(next);

  // Calcul serveur, différé de 300 ms ; une réponse périmée (sélection modifiée entre-temps) est ignorée.
  const [blocked, setBlocked] = useState<PreviewState>(initialPreview ?? { status: 'idle' });
  const [retry, setRetry] = useState(0);
  const latest = useRef(0);
  const key = JSON.stringify([countryId, driver, vehicle, next.expiryRequired]);
  useEffect(() => {
    const ticket = ++latest.current;
    if (!preview || unchanged || problem) {
      setBlocked({ status: 'idle' });
      return;
    }
    setBlocked({ status: 'loading' });
    const timer = setTimeout(() => {
      preview(countryId, { driver, vehicle, expiryRequired: next.expiryRequired })
        .then((r) => { if (ticket === latest.current) setBlocked(r); })
        .catch(() => { if (ticket === latest.current) setBlocked({ status: 'error', message: 'le serveur n’a pas répondu.' }); });
    }, 300);
    return () => clearTimeout(timer);
    // `key` résume la sélection ; `retry` relance le calcul à la demande.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retry, unchanged, !!problem, preview]);

  return (
    <>
      <form id="documents-form" action={action} className="stack">
        <input type="hidden" name="countryId" value={countryId} />
        <input type="hidden" name="version" value={version} />
        <fieldset className="stack">
          <legend>Pièces du conducteur</legend>
          {DRIVER_DOC_TYPES.map((t: DocType) => <Check key={t} name="driver" value={t} label={`${docLabel(t)} · obligatoire`} checked={driver.includes(t)} onChange={(on) => setDriver((l) => toggle(l, t, on))} />)}
        </fieldset>
        <fieldset className="stack">
          <legend>Pièces de chaque véhicule</legend>
          {VEHICLE_DOC_TYPES.map((t: DocType) => <Check key={t} name="vehicle" value={t} label={`${docLabel(t)} · obligatoire`} checked={vehicle.includes(t)} onChange={(on) => setVehicle((l) => toggle(l, t, on))} />)}
        </fieldset>
        <fieldset className="stack">
          <legend>Date d’expiration obligatoire</legend>
          {[...new Set([...driver, ...vehicle])].length === 0 && <p className="muted small">Cochez d’abord au moins une pièce.</p>}
          {[...new Set([...driver, ...vehicle])].map((t) => <Check key={t} name="expiryRequired" value={t} label={docLabel(t)} checked={expiry.includes(t)} onChange={(on) => setExpiry((l) => toggle(l, t, on))} />)}
        </fieldset>
      </form>

      <section className="preview" aria-live="polite">
        <p><strong>Ce que cette publication change</strong> (version {version} → version {version + 1})</p>
        {unchanged && <p className="muted">Aucun changement par rapport à la politique en vigueur.</p>}
        {diff.added.length > 0 && <p>Pièces rendues obligatoires : {diff.added.join(', ')}</p>}
        {diff.removed.length > 0 && <p>Pièces qui ne sont plus exigées : {diff.removed.join(', ')}</p>}
        {diff.expiryAdded.length > 0 && <p>Échéance désormais obligatoire : {diff.expiryAdded.join(', ')}</p>}
        {diff.expiryRemoved.length > 0 && <p>Échéance plus obligatoire : {diff.expiryRemoved.join(', ')}</p>}
      </section>
      {blocksImmediately(diff) && <InlineAlert>Ajouter une pièce obligatoire bloque immédiatement les conducteurs concernés.</InlineAlert>}
      <BlockedPreviewCounter state={blocked} onRetry={() => setRetry((n) => n + 1)} />
      {problem && <p className="field-error" role="alert">{problem}</p>}

      <div className="row">
        <button type="button" className="btn primary" disabled={unchanged || !!problem} onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
          Publier la version {version + 1}
        </button>
      </div>

      <dialog ref={dialog} className="modal" aria-labelledby="docs-dialog-title" onClose={() => setError(null)}>
        <div className="stack">
          <h2 id="docs-dialog-title">Publier la version {version + 1} des pièces exigées</h2>
          {blocksImmediately(diff)
            ? <p>Les conducteurs ou véhicules qui n’ont pas la pièce ajoutée seront bloqués dès la publication.</p>
            : <p>La nouvelle politique s’applique dès la publication.</p>}
          <BlockedPreviewCounter state={blocked} onRetry={() => setRetry((n) => n + 1)} />
          <label>
            Motif (obligatoire)
            <textarea ref={reason} name="reason" form="documents-form" required minLength={REASON_RULES.review.min} maxLength={REASON_RULES.review.max} aria-invalid={error ? true : undefined} />
          </label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <p className="muted small">{AUDIT_NOTICE}</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>Annuler</button>
            <button
              type="submit"
              form="documents-form"
              className="btn primary"
              onClick={(e) => {
                const p = validateReason(reason.current?.value, REASON_RULES.review);
                if (p) {
                  e.preventDefault();
                  setError(p);
                }
              }}
            >
              Publier
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Champs « Motif » et « Date d’effet » des règles financières (A19). */
export function PolicyMetaFields() {
  return (
    <div className="row">
      <label>
        Motif de la modification (obligatoire, 5 caractères minimum)
        <input name="reason" type="text" required minLength={REASON_RULES.review.min} maxLength={REASON_RULES.review.max} />
      </label>
      <label>
        Date d’effet (heure du Bénin)
        <input name="effectiveFrom" type="datetime-local" aria-describedby="effect-help" />
        <span id="effect-help" className="muted small">Vide = dès l’enregistrement. Pas dans le passé, au plus un an à l’avance.</span>
      </label>
    </div>
  );
}

/** « Ce qui change pour les nouvelles réservations » : avant / après, avec rappel que l’existant garde ses règles. */
export function ChangeSummary({ before, after, unchanged }: { before: string; after: string; unchanged: boolean }) {
  return (
    <section className="preview" aria-live="polite">
      <p><strong>Ce qui change pour les nouvelles réservations</strong></p>
      {unchanged ? <p className="muted">Aucun changement par rapport à la version en vigueur.</p> : (
        <>
          <p>Avant : {before}</p>
          <p>Après : {after}</p>
        </>
      )}
      <p className="muted small">Les réservations existantes gardent les règles de la version qu’elles ont acceptée.</p>
    </section>
  );
}
