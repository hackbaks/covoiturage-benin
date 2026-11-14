'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './controls';

interface ConfirmProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Action destructrice : le bouton de confirmation prend la teinte danger. */
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Boîte de confirmation (équivalent de `Alert.alert` du mobile) sur l'élément <dialog> natif : focus piégé,
 * Échap pour annuler, fond inerte et annoncé aux lecteurs d'écran sans code supplémentaire.
 */
export function Confirm({ open, title, children, confirmLabel, cancelLabel = 'Annuler', danger, busy, onConfirm, onCancel }: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="ui-dialog" aria-labelledby="ui-dialog-title" onCancel={(e) => { e.preventDefault(); if (!busy) onCancel(); }}>
      <div className="ui-dialog__body">
        <h2 id="ui-dialog-title" className="ui-h2">
          {title}
        </h2>
        <div className="ui-body">{children}</div>
        <div className="ui-dialog__actions">
          <Button title={cancelLabel} variant="secondary" onClick={onCancel} disabled={busy} />
          <Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy} />
        </div>
      </div>
    </dialog>
  );
}
