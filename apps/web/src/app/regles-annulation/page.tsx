import type { Metadata } from 'next';
import Link from 'next/link';
import { Notice } from '@/components/layout';
import { fetchCancellationPolicy } from '@/lib/stage8-api';
import { effectiveSince, tierRows } from '@/lib/stage8-format';

export const metadata: Metadata = { title: 'Règles d’annulation' };
export const dynamic = 'force-dynamic';

/** D2 : page de lecture (police `reading`). Les paliers viennent de GET /cancellation-policy. Aucun Reveal, aucun texte juridique ajouté. */
export default async function CancellationRulesPage() {
  const result = await fetchCancellationPolicy();
  return (
    <div className="container container--reading" style={{ paddingBlock: 'var(--space-12)', fontFamily: 'var(--font-family-reading)' }}>
      <h1 id="titre-page" className="display" style={{ fontSize: 'var(--text-h2)', maxWidth: 'none' }}>
        Règles d’annulation
      </h1>
      {!result.ok ? (
        <Notice label="Règles indisponibles" tone="warning">
          <p>{result.message} Réessayez dans quelques instants.</p>
        </Notice>
      ) : (
        <>
          <p className="legal-meta small">
            <span>{effectiveSince(result.data.effectiveFrom) ? `Version ${result.data.version}, en vigueur depuis le ${effectiveSince(result.data.effectiveFrom)}` : `Version ${result.data.version}`}</span>
          </p>
          <p>Quand un passager annule sa réservation, la part remboursée dépend du temps restant avant le départ. Voici les paliers en vigueur.</p>
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <caption className="small muted" style={{ textAlign: 'left', paddingBottom: 'var(--space-2)' }}>
              Paliers d’annulation par le passager, version {result.data.version}
            </caption>
            <thead>
              <tr>
                <th scope="col" style={cell}>Délai avant le départ</th>
                <th scope="col" style={cell}>Ce qui est remboursé</th>
              </tr>
            </thead>
            <tbody>
              {tierRows(result.data.tiers).map((row) => (
                <tr key={row.window}>
                  <td style={cell}>{row.window}</td>
                  <td style={cell}>{row.outcome}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginTop: 'var(--space-4)' }}>
            Une réservation garde les règles en vigueur au moment où elle a été faite. Les conditions complètes figurent dans les <Link href="/conditions">conditions d’utilisation</Link> (version provisoire).
          </p>
        </>
      )}
    </div>
  );
}

const cell = { textAlign: 'left', padding: 'var(--space-3) var(--space-4)', border: 'var(--border-width) solid var(--color-border)' } as const;
