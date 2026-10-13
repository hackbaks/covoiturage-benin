import type { Metadata } from 'next';
import Link from 'next/link';
import { Notice } from '@/components/layout';
import { SearchForm, type SearchValues } from '@/components/SearchForm';
import { DemoBadge, TripCard } from '@/components/TripCard';
import { filterDemoTrips } from '@/data/demo-trips';

export const metadata: Metadata = { title: 'Résultats de recherche' };

type RawParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));
const toPositive = (v: string): number | undefined => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** W02 : formulaire en haut, filtres, liste de cartes et panneau de carte. Aucun Reveal sur cette page. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const raw = await searchParams;
  const values: SearchValues = {
    from: first(raw.from).slice(0, 80),
    to: first(raw.to).slice(0, 80),
    date: first(raw.date).slice(0, 10),
    places: first(raw.places).slice(0, 2),
    maxPrice: first(raw.maxPrice).slice(0, 7),
    sort: first(raw.sort) === 'price' ? 'price' : 'time',
  };
  const trips = filterDemoTrips({
    from: values.from,
    to: values.to,
    places: toPositive(values.places ?? ''),
    maxPrice: toPositive(values.maxPrice ?? ''),
    sort: values.sort === 'price' ? 'price' : 'time',
  });

  return (
    <div className="container container--search" style={{ paddingBlock: 'var(--space-12)' }}>
      <h1 id="titre-page" className="display" style={{ fontSize: 'var(--text-h2)' }}>
        Résultats de recherche
      </h1>
      <SearchForm values={values} withFilters idPrefix="resultats" />
      <p role="status" aria-live="polite">
        <DemoBadge /> <span className="small">{trips.length} trajet{trips.length > 1 ? 's' : ''} de démonstration. La date n’est pas prise en compte dans cet aperçu.</span>
      </p>
      <div className="results">
        <section aria-labelledby="liste-trajets">
          <h2 id="liste-trajets" style={{ fontSize: 'var(--text-h4)' }}>
            Trajets
          </h2>
          {trips.length === 0 ? (
            <Notice label="Aucun résultat">
              <p>
                Aucun trajet de démonstration ne correspond. Modifiez vos critères ou <Link href="/recherche">réinitialisez la recherche</Link>.
              </p>
            </Notice>
          ) : (
            <div className="stack">
              {trips.map((trip) => (
                <TripCard key={trip.id} trip={trip} />
              ))}
            </div>
          )}
          <p className="small muted">Pour réserver, connectez-vous dans l’application : « Connectez-vous pour réserver ».</p>
        </section>
        <aside className="map-placeholder" aria-labelledby="carte">
          <h2 id="carte" style={{ fontSize: 'var(--text-h5)' }}>
            Carte
          </h2>
          <p className="muted">Aperçu à venir. En attendant, les points de rendez-vous sont indiqués en texte :</p>
          <ul>
            {trips.map((trip) => (
              <li key={trip.id}>
                {trip.from} : {trip.meetingPoint}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
