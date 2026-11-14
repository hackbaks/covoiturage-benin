'use client';

import { useId, useRef } from 'react';
import { Button } from './controls';

interface FilePickerProps {
  title: string;
  /** Types acceptés par le sélecteur du téléphone (ex. `image/jpeg,image/png,application/pdf`). */
  accept: string;
  /** Ouvre directement l'appareil photo (téléphone). */
  capture?: boolean;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'outline' | 'quiet';
  onPick: (file: File) => void;
}

/** Bouton qui ouvre le sélecteur de fichiers du téléphone (photo, galerie, PDF). L'entrée native reste invisible mais accessible au clavier via le bouton. */
export function FilePicker({ title, accept, capture, loading, disabled, variant = 'secondary', onPick }: FilePickerProps) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      <input
        ref={ref}
        id={id}
        type="file"
        accept={accept}
        {...(capture ? { capture: 'environment' as const } : {})}
        className="ui-sr"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // permet de choisir deux fois le même fichier
          if (file) onPick(file);
        }}
      />
      <Button title={title} variant={variant} loading={loading} disabled={disabled} onClick={() => ref.current?.click()} />
    </>
  );
}
