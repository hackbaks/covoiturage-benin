import type { ReactNode } from 'react';

/**
 * Kit d'interface de l'espace connecté, jumeau de apps/mobile/src/ui/kit.tsx : mêmes composants, mêmes tailles,
 * mêmes états. Habillage dans app/app/ui.css (variables du design system uniquement).
 */
export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export function Screen({ children }: { children: ReactNode }) {
  return <div className="ui-screen">{children}</div>;
}

export function H1({ children }: { children: ReactNode }) {
  return <h1 className="ui-h1">{children}</h1>;
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="ui-h2">{children}</h2>;
}

/** `reading` : longs textes (textes juridiques, charte) en Geist, comme le mobile. */
export function Body({ children, muted, small, reading }: { children: ReactNode; muted?: boolean; small?: boolean; reading?: boolean }) {
  const cls = ['ui-body', muted && 'ui-body--muted', small && 'ui-body--small', reading && 'ui-body--reading'].filter(Boolean).join(' ');
  return <p className={cls}>{children}</p>;
}

/** Carte : fond de surface, bordure de 1 px, angles carrés, aucune ombre (référence Omarchy). */
export function Card({ children, as: Tag = 'div' }: { children: ReactNode; as?: 'div' | 'section' | 'article' | 'li' }) {
  return <Tag className="ui-card">{children}</Tag>;
}

/** Pastille de statut : teinte de statut ET libellé (la couleur seule ne porte jamais le sens). */
export function Badge({ text, tone = 'neutral' }: { text: string; tone?: Tone }) {
  return <span className={`ui-badge ui-badge--${tone}`}>{text}</span>;
}

export function Banner({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'good' | 'warn' }) {
  return (
    <div role="alert" className={`ui-banner ui-banner--${tone}`}>
      {children}
    </div>
  );
}

export function Loading({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="ui-loading" role="status" aria-label={label}>
      <span className="ui-spinner" aria-hidden="true" />
      <span className="ui-body--muted">{label}</span>
    </div>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      <H2>{title}</H2>
      {text ? <Body muted>{text}</Body> : null}
      {action}
    </div>
  );
}

export function Row({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return <div className={wrap ? 'ui-row ui-row--wrap' : 'ui-row'}>{children}</div>;
}

export function Divider() {
  return <hr className="ui-divider" />;
}
