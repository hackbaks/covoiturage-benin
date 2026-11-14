'use client';

import { useId, type ReactNode } from 'react';

interface CheckRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

/** Case à cocher accessible (jumeau de CheckRow du mobile) : zone de 48 px, état annoncé par la case native, ✓ visible (jamais la couleur seule). */
export function CheckRow({ checked, onChange, children }: CheckRowProps) {
  const id = useId();
  return (
    <label htmlFor={id} className="ui-check">
      <input id={id} type="checkbox" className="ui-check__input" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="ui-check__box" aria-hidden="true">
        {checked ? '✓' : ''}
      </span>
      <span className="ui-body">{children}</span>
    </label>
  );
}
