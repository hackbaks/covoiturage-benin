import { Reveal } from '@covoiturage/design-system/web/Reveal';
import type { Metadata } from 'next';
import { CorridorMap } from '@/components/Stage8Map';
import { Notice, PageHero, Section } from '@/components/layout';
import { loadCorridorsByCountry } from '@/lib/stage8-api';
import { corridorLabel } from '@/lib/stage8-format';

export const metadata: Metadata = { title: 'Où nous roulons' };
/** Données publiques de l'API lues à chaque requête : jamais figées au moment de la construction. */
export const dynamic = 'force-dynamic';

/** D1 : pays ouverts et corridors ouverts, carte schématique et équivalent texte. */
export default async function WhereWeDrivePage() {
  const result = await loadCorridorsByCountry();
  return (
    <>
      <PageHero eyebrow="Le service" title="Où nous roulons" lead="Les pays et les liaisons ouverts aujourd’hui. La liste vient directement du service : elle change quand une liaison ouvre ou ferme." />
      {!result.ok ? (
        <Section titleId="indisponible" width="editorial">
          <Notice label="Liste indisponible" tone="warning">
            <p id="indisponible">{result.message} Réessayez dans quelques instants.</p>
          </Notice>
        </Section>
      ) : result.data.length === 0 ? (
        <Section titleId="aucun-pays" width="editorial">
          <Notice label="Aucun pays ouvert">
            <p id="aucun-pays">Le service n’est pas encore ouvert dans un pays.</p>
          </Notice>
        </Section>
      ) : (
        result.data.map(({ country, corridors }, i) => (
          <Section key={country.id} titleId={`pays-${country.id}`} tone={i % 2 === 0 ? 'subtle' : 'default'} width="editorial">
            <Reveal>
              <h2 id={`pays-${country.id}`}>{country.name}</h2>
              <p className="muted">Monnaie des trajets : {country.currencyCode === 'XOF' ? 'franc CFA (FCFA)' : country.currencyCode}.</p>
              {!corridors.ok ? (
                <Notice label="Liaisons indisponibles" tone="warning">
                  <p>{corridors.message}</p>
                </Notice>
              ) : corridors.data.length === 0 ? (
                <Notice label="Aucune liaison ouverte">
                  <p>Aucune liaison n’est ouverte dans ce pays pour le moment.</p>
                </Notice>
              ) : (
                <div className="grid-12">
                  <div className="col-6">
                    <h3>Liaisons ouvertes</h3>
                    <ul>
                      {corridors.data.map((c) => (
                        <li key={c.id}>{corridorLabel(c)}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="col-6">
                    <CorridorMap corridors={corridors.data} label={`Carte schématique des liaisons ouvertes en ${country.name} : ${corridors.data.map(corridorLabel).join(', ')}`} />
                  </div>
                </div>
              )}
            </Reveal>
          </Section>
        ))
      )}
    </>
  );
}
