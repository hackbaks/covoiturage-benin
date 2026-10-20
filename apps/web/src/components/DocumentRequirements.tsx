import { Notice } from '@/components/layout';
import type { ApiResult, CountryDocuments } from '@/lib/stage8-api';
import { documentLabel } from '@/lib/stage8-format';

function DocList({ title, types, expiry }: { title: string; types: string[]; expiry: string[] }) {
  return (
    <div>
      <h4 style={{ fontSize: 'var(--text-h6)' }}>{title}</h4>
      {types.length === 0 ? (
        <p className="muted">Aucune pièce exigée.</p>
      ) : (
        <ul>
          {types.map((t) => (
            <li key={t}>
              {documentLabel(t)}
              {expiry.includes(t) ? <span className="muted"> (date d’expiration obligatoire)</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Pièces exigées, par pays ouvert (données de GET /countries/:id/document-requirements). États : erreur, aucun pays, liste. */
export function DocumentRequirementsList({ result, headingLevel = 3 }: { result: ApiResult<CountryDocuments[]>; headingLevel?: 2 | 3 }) {
  if (!result.ok) {
    return (
      <Notice label="Liste indisponible" tone="warning">
        <p>{result.message} Réessayez dans quelques instants.</p>
      </Notice>
    );
  }
  if (result.data.length === 0) {
    return (
      <Notice label="Aucun pays ouvert">
        <p>Le service n’est pas encore ouvert dans un pays : aucune liste de pièces à afficher.</p>
      </Notice>
    );
  }
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <div className="stack">
      {result.data.map(({ country, requirements }) => (
        <details key={country.id} className="faq__item card" open={result.data.length === 1}>
          <summary>
            <Heading style={{ fontSize: 'var(--text-h5)', margin: 0 }}>{country.name}</Heading>
          </summary>
          {requirements.ok ? (
            <>
              <div className="cards cards--2">
                <DocList title="Votre profil" types={requirements.data.driver} expiry={requirements.data.expiryRequired} />
                <DocList title="Chaque véhicule utilisé" types={requirements.data.vehicle} expiry={requirements.data.expiryRequired} />
              </div>
              <p className="small muted">Liste en vigueur : version {requirements.data.version}. Chaque pièce est examinée par une personne de l’équipe.</p>
            </>
          ) : (
            <Notice label="Liste indisponible" tone="warning">
              <p>{requirements.message}</p>
            </Notice>
          )}
        </details>
      ))}
    </div>
  );
}
