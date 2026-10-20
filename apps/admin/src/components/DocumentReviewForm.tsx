'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { AUDIT_NOTICE } from '@/components/ConfirmDialog';
import { DECISION_LABELS, DOCUMENT_NOTE_RULE, validateDecision, type ReviewDecision } from '@/lib/stage8-verif-model';

const CONFIRM: Partial<Record<ReviewDecision, string>> = {
  REJECTED: 'Refuser cette pièce ? Le conducteur est prévenu avec le motif.',
  TO_COMPLETE: 'Demander un complément ? Le conducteur est prévenu avec le motif.',
};

const VARIANT: Record<ReviewDecision, string> = { VERIFIED: 'btn primary', REJECTED: 'btn danger', TO_COMPLETE: 'btn' };

function Decision({ decision }: { decision: ReviewDecision }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="decision" value={decision} className={VARIANT[decision]} disabled={pending} formNoValidate>
      {pending ? 'Envoi…' : DECISION_LABELS[decision]}
    </button>
  );
}

/**
 * Décision sur une pièce : la date d'expiration lue sur la pièce peut être corrigée ; un refus ou une demande de
 * complément exige un motif de 3 à 300 caractères (contrôlé ici puis par l'API). Seules les décisions utiles sont proposées.
 */
export function DocumentReviewForm({
  action, vehicleId, documentId, expiresDay, decisions,
}: {
  action: (formData: FormData) => void | Promise<void>;
  vehicleId: string;
  documentId: string;
  /** Date d'expiration actuelle (AAAA-MM-JJ) ou chaîne vide. */
  expiresDay: string;
  decisions: ReviewDecision[];
}) {
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      action={action}
      className="stack"
      onSubmit={(e) => {
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const decision = submitter?.value ?? '';
        const note = String(new FormData(e.currentTarget).get('note') ?? '');
        const problem = validateDecision(decision, note);
        if (problem) {
          e.preventDefault();
          setError(problem);
          return;
        }
        const ask = CONFIRM[decision as ReviewDecision];
        if (ask && !window.confirm(ask)) {
          e.preventDefault();
          return;
        }
        setError(null);
      }}
    >
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <input type="hidden" name="documentId" value={documentId} />
      <label>
        Date d’expiration lue sur la pièce
        <input type="date" name="expiresAt" defaultValue={expiresDay} />
      </label>
      <p className="muted small">Corrigez la date si le conducteur s’est trompé ou ne l’a pas renseignée. Laissez-la telle quelle pour ne rien changer.</p>
      <label>
        Motif (obligatoire pour un refus ou un complément ; transmis au conducteur)
        <textarea name="note" maxLength={DOCUMENT_NOTE_RULE.max} aria-invalid={error ? true : undefined} aria-describedby={error ? 'note-error' : undefined} />
      </label>
      {error && <p id="note-error" className="field-error" role="alert">{error}</p>}
      <p className="muted small">{AUDIT_NOTICE}</p>
      <div className="row">
        {decisions.map((d) => <Decision key={d} decision={d} />)}
      </div>
    </form>
  );
}
