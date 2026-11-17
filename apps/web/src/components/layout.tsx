import type { ReactNode } from 'react';

type Tone = 'default' | 'subtle';

interface SectionProps {
  /** Identifiant du titre de la section (relie la région à son titre). */
  titleId: string;
  tone?: Tone;
  /** Largeur de contenu : standard (1280), éditorial (1200) ou recherche (1360). */
  width?: 'default' | 'editorial' | 'search';
  children: ReactNode;
}

/** Section pleine largeur ; alterne `bg` et `bg-subtle`, séparée par un filet de 1 px. */
export function Section({ titleId, tone = 'default', width = 'default', children }: SectionProps) {
  const widthClass = width === 'default' ? '' : ` container--${width}`;
  return (
    <section className={`section section--${tone}`} aria-labelledby={titleId}>
      <div className={`container${widthClass}`}>{children}</div>
    </section>
  );
}

interface PageHeroProps {
  title: string;
  lead?: string;
  eyebrow?: string;
  children?: ReactNode;
}

/** Ouverture de page : le seul H1 de la page. */
export function PageHero({ title, lead, eyebrow, children }: PageHeroProps) {
  return (
    <section className="section section--hero" aria-labelledby="titre-page">
      <div className="container container--editorial">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 id="titre-page" className="display">
          {title}
        </h1>
        {lead ? <p className="lead">{lead}</p> : null}
        {children}
      </div>
    </section>
  );
}

/** Bandeau d'information ou d'avertissement : un libellé, jamais la couleur seule. */
export function Notice({ label, tone = 'info', children }: { label: string; tone?: 'info' | 'warning'; children: ReactNode }) {
  return (
    <div className={`notice notice--${tone}`} role="note">
      <p className="notice__label">{label}</p>
      <div>{children}</div>
    </div>
  );
}

/** Espace réservé neutre pour une photographie à venir (aucun portrait simulé). */
export function PhotoPlaceholder({ caption }: { caption: string }) {
  return (
    <figure className="photo-placeholder">
      <div className="photo-placeholder__box" role="img" aria-label={`Photographie à venir : ${caption}`}>
        Photographie à venir
      </div>
      <figcaption className="small">{caption}</figcaption>
    </figure>
  );
}
