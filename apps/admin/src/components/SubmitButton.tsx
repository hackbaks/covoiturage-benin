'use client';

import { useFormStatus } from 'react-dom';

/**
 * Bouton d'envoi : désactivé pendant l'envoi (pas de double soumission) et, pour les actions sensibles,
 * demande une confirmation avant d'envoyer.
 */
export function SubmitButton({
  children,
  variant,
  confirm,
  pendingText = 'Envoi…',
}: {
  children: React.ReactNode;
  variant?: 'primary' | 'danger';
  confirm?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`btn${variant ? ` ${variant}` : ''}`}
      disabled={pending}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? pendingText : children}
    </button>
  );
}
