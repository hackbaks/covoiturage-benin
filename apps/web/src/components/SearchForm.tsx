import Link from 'next/link';

export interface SearchValues {
  from?: string;
  to?: string;
  date?: string;
  places?: string;
  maxPrice?: string;
  sort?: string;
}

interface SearchFormProps {
  values?: SearchValues;
  /** Affiche aussi les filtres (prix maximum, tri) de la page de résultats. */
  withFilters?: boolean;
  idPrefix?: string;
}

/** Formulaire de recherche (méthode GET vers W02). Tous les champs ont un libellé visible. */
export function SearchForm({ values = {}, withFilters = false, idPrefix = 'recherche' }: SearchFormProps) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <form action="/recherche" method="get" className="search-form" aria-label="Rechercher un trajet">
      <div className="field">
        <label htmlFor={id('depart')}>Départ</label>
        <input id={id('depart')} name="from" type="text" autoComplete="off" placeholder="Ex. Porto-Novo" defaultValue={values.from ?? ''} />
      </div>
      <div className="field">
        <label htmlFor={id('destination')}>Destination</label>
        <input id={id('destination')} name="to" type="text" autoComplete="off" placeholder="Ex. Cotonou" defaultValue={values.to ?? ''} />
      </div>
      <div className="field">
        <label htmlFor={id('date')}>Date</label>
        <input id={id('date')} name="date" type="date" defaultValue={values.date ?? ''} />
      </div>
      <div className="field">
        <label htmlFor={id('places')}>Places</label>
        <select id={id('places')} name="places" defaultValue={values.places ?? '1'}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      {withFilters ? (
        <>
          <div className="field">
            <label htmlFor={id('prix')}>Prix maximum par place (FCFA)</label>
            <input id={id('prix')} name="maxPrice" type="number" inputMode="numeric" min={0} step={100} defaultValue={values.maxPrice ?? ''} />
          </div>
          <div className="field">
            <label htmlFor={id('tri')}>Trier par</label>
            <select id={id('tri')} name="sort" defaultValue={values.sort ?? 'time'}>
              <option value="time">Heure de départ</option>
              <option value="price">Prix croissant</option>
            </select>
          </div>
        </>
      ) : null}
      <div className="search-form__actions">
        <button type="submit" className="btn btn--primary">
          Rechercher
        </button>
        {withFilters ? (
          <Link href="/recherche" className="btn">
            Réinitialiser
          </Link>
        ) : null}
      </div>
    </form>
  );
}
