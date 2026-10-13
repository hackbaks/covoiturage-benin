'use client';

import { useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { REASON_RULES, validateReason, type ReasonRule } from '@/lib/reason';

export const AUDIT_NOTICE = 'Cette action sera enregistrée dans le journal d’audit.';

function Confirm({ label, variant }: { label: string; variant?: 'primary' | 'danger' }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`btn${variant ? ` ${variant}` : ''}`} disabled={pending}>
      {pending ? 'Envoi…' : label}
    </button>
  );
}

export interface ConfirmDialogProps {
  /** Texte du bouton qui ouvre la modale. */
  trigger: string;
  title: string;
  /** Conséquence rappelée avant confirmation. */
  consequence: React.ReactNode;
  action: (formData: FormData) => void | Promise<void>;
  /** Champs cachés transmis à l'action (identifiants). */
  fields?: Record<string, string>;
  confirmLabel?: string;
  variant?: 'primary' | 'danger';
  /** Motif obligatoire (par défaut) ; `false` pour une confirmation simple. */
  reasonRequired?: boolean;
  reasonLabel?: string;
  reasonRule?: ReasonRule;
  /** Champs supplémentaires du formulaire (montant…). */
  children?: React.ReactNode;
}

/**
 * Modale de confirmation pour les actions sensibles : rappelle la conséquence, exige un motif (contrôlé avant envoi,
 * puis par l'API) et prévient que l'action est journalisée. Élément `<dialog>` natif : focus piégé, Échap ferme,
 * aucune animation.
 */
export function ConfirmDialog({
  trigger, title, consequence, action, fields = {}, confirmLabel = 'Confirmer', variant = 'primary',
  reasonRequired = true, reasonLabel = 'Motif (obligatoire)', reasonRule = REASON_RULES.default, children,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const id = `dlg-${title.replace(/\W+/g, '-').toLowerCase()}-${fields.id ?? fields.paymentId ?? ''}`;

  return (
    <>
      <button type="button" className={`btn${variant === 'danger' ? ' danger' : ''}`} onClick={() => ref.current?.showModal()} aria-haspopup="dialog">
        {trigger}
      </button>
      <dialog ref={ref} className="modal" aria-labelledby={`${id}-t`} onClose={() => setError(null)}>
        <form
          action={action}
          className="stack"
          onSubmit={(e) => {
            if (!reasonRequired) return;
            const reason = String(new FormData(e.currentTarget).get('reason') ?? '');
            const problem = validateReason(reason, reasonRule);
            if (problem) {
              e.preventDefault();
              setError(problem);
            }
          }}
        >
          <h2 id={`${id}-t`}>{title}</h2>
          <div>{consequence}</div>
          {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          {children}
          {reasonRequired && (
            <label>
              {reasonLabel}
              <textarea name="reason" required minLength={reasonRule.min} maxLength={reasonRule.max} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} />
            </label>
          )}
          {error && <p id={`${id}-e`} className="field-error" role="alert">{error}</p>}
          <p className="muted small">{AUDIT_NOTICE}</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => ref.current?.close()}>Annuler</button>
            <Confirm label={confirmLabel} variant={variant} />
          </div>
        </form>
      </dialog>
    </>
  );
}
