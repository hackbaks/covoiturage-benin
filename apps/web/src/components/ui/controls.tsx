'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ChevronRight } from 'lucide-react';
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'quiet' | 'danger';

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'title'> {
  title: string;
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: LucideIcon;
}

/**
 * Contrat du design system : primaire (accent), secondaire (fond atténué), contour, discret, danger.
 * Désactivé : couleur ET contraste distincts (jamais seulement une baisse d'opacité) ; le chargement garde l'aspect et la largeur.
 */
export function Button({ title, variant = 'primary', loading, disabled, type = 'button', icon: Icon, ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={`ui-button ui-button--${variant}`}>
      {loading ? <span className="ui-spinner" aria-hidden="true" /> : Icon ? <Icon size={18} strokeWidth={1.75} aria-hidden="true" /> : null}
      {loading ? null : title}
      {loading ? <span className="ui-sr">{title}</span> : null}
    </button>
  );
}

/** Lien présenté comme un bouton (navigation). */
export function ButtonLink({ href, title, variant = 'primary', icon: Icon }: { href: string; title: string; variant?: ButtonVariant; icon?: LucideIcon }) {
  return (
    <Link href={href} className={`ui-button ui-button--${variant}`}>
      {Icon ? <Icon size={18} strokeWidth={1.75} aria-hidden="true" /> : null}
      {title}
    </Link>
  );
}

/** Liste de navigation (profil, réglages) : une rangée par destination, icône Lucide, libellé, chevron. */
export function MenuList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="ui-menu" aria-label={label}>
      {children}
    </ul>
  );
}

export function MenuItem({ href, title, icon: Icon }: { href: string; title: string; icon: LucideIcon }) {
  return (
    <li>
      <Link href={href} className="ui-menu__item">
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="ui-menu__icon" />
        <span className="ui-menu__label">{title}</span>
        <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" className="ui-menu__chevron" />
      </Link>
    </li>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> {
  label: string;
  error?: string | null;
  hint?: string;
}

/** Libellé visible (le placeholder ne le remplace pas) ; focus : bordure d'accent plus épaisse ; erreur : teinte danger et message annoncé. */
export function TextField({ label, error, hint, id, ...rest }: TextFieldProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const noteId = `${fieldId}-note`;
  return (
    <div className="ui-field">
      <label htmlFor={fieldId} className="ui-field__label">
        {label}
      </label>
      <input {...rest} id={fieldId} className={error ? 'ui-input ui-input--error' : 'ui-input'} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? noteId : undefined} />
      {error ? (
        <p id={noteId} role="alert" className="ui-field__error">
          {error}
        </p>
      ) : hint ? (
        <p id={noteId} className="ui-field__hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface ChipsProps<T extends string | number> {
  options: { value: T; label: string }[];
  value: T | T[];
  onChange: (v: T) => void;
  multiple?: boolean;
  label?: string;
}

/** Choix parmi quelques options (nombre de places, jours…) : zone tactile de 44 × 48 px au minimum. */
export function Chips<T extends string | number>({ options, value, onChange, multiple, label }: ChipsProps<T>): ReactNode {
  const selected = (v: T) => (multiple ? (value as T[]).includes(v) : value === v);
  return (
    <div role={multiple ? 'group' : 'radiogroup'} aria-label={label} className="ui-chips">
      {options.map((o) => (
        <button key={String(o.value)} type="button" role={multiple ? 'checkbox' : 'radio'} aria-checked={selected(o.value)} onClick={() => onChange(o.value)} className={selected(o.value) ? 'ui-chip ui-chip--on' : 'ui-chip'}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
