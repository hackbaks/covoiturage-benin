import Link from 'next/link';
import { LEGAL_NAV } from '@/lib/site';
import { LEGAL_STATUS } from '@/data/legal';
import { hasPlaceholders } from '@/lib/legal-source';
import { Notice } from '@/components/layout';

/** W08 : gabarit de lecture (Geist 17/28, 720 px), sommaire collant à gauche, version et bandeau « Version provisoire ». Aucun Reveal. */
export function LegalPage({ text, validated = false }: { text: { title: string; version: string; paragraphs: readonly string[] }; validated?: boolean }) {
  // Définitif seulement si validé ET sans champ « [ … ] » restant : un texte incomplet ne se présente jamais comme validé.
  const provisional = !validated || hasPlaceholders(text.paragraphs);
  const isBullet = (p: string) => p.startsWith('- ');
  return (
    <div className="container container--editorial" style={{ paddingBlock: 'var(--space-12)' }}>
      <h1 id="titre-page" className="display" style={{ fontSize: 'var(--text-h2)', maxWidth: 'none' }}>
        {text.title}
      </h1>
      {provisional ? (
        <Notice label={LEGAL_STATUS} tone="warning">
          <p>
            Ce texte est un projet. Il n’a pas été validé par un avocat et ne doit pas être considéré comme définitif. Certains passages restent à compléter entre crochets, et il sera mis à jour pour refléter le prix fixé par le conducteur, la commission et le paiement par Mobile Money.
          </p>
        </Notice>
      ) : null}
      <div className="legal-layout">
        <nav className="legal-toc" aria-label="Textes légaux">
          <ul>
            {LEGAL_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <article className="legal-text">
          <p className="legal-meta small">
            <span>Version : {text.version}</span>
            {provisional ? <span>Statut : {LEGAL_STATUS}</span> : null}
          </p>
          {text.paragraphs.map((p) => (isBullet(p) ? <p key={p} className="legal-bullet">{p.slice(2)}</p> : <p key={p}>{p}</p>))}
        </article>
      </div>
    </div>
  );
}
