import Link from 'next/link';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { KeyValue, Table } from '@/components/ui';
import { formatDateTime, formatXof } from '@/lib/format';
import type { ActivationStatus, CancellationVersion, CityRow, CommissionVersion, CorridorRow, CountryRow } from '@/lib/stage8-config-api';
import {
  describeSettingValue, settingOriginLabel, sortedVersions, statusTone, STATUS_WORDS, tierLines, versionStates, VERSION_STATE_LABELS, ZERO_DECIMAL_CURRENCIES, type VersionState,
} from '@/lib/stage8-config-logic';
import { REASON_RULES } from '@/lib/reason';
import type { CountrySettingDef } from '@/lib/stage8-config-logic';

type Action = (formData: FormData) => void | Promise<void>;

/** Statut ouvert / fermé : teinte et libellé. */
export function OpenClosedBadge({ status }: { status: ActivationStatus }) {
  return <span className={`badge ${statusTone(status)}`}>{STATUS_WORDS[status]}</span>;
}

/** Message d'erreur d'API affiché à la place d'une page vide. */
export function LoadError({ message }: { message: string }) {
  return <p className="flash err" role="alert">{message}</p>;
}

/** Sélecteur de pays (formulaire GET : fonctionne sans script). */
export function CountryPicker({ countries, current, path, extra, allLabel }: { countries: CountryRow[]; current?: string; path: string; extra?: Record<string, string | undefined>; allLabel?: string }) {
  return (
    <form method="get" action={path} className="row card">
      <label>
        Pays
        <select name="pays" defaultValue={current ?? ''}>
          {allLabel && <option value="">{allLabel}</option>}
          {countries.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.isoCode})</option>)}
        </select>
      </label>
      {Object.entries(extra ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <button type="submit" className="btn primary">Afficher</button>
    </form>
  );
}

export function CountryTable({ countries }: { countries: CountryRow[] }) {
  return (
    <Table head={['Nom', 'Code', 'Devise', 'Fuseau', 'Statut', 'Villes', 'Corridors']} empty={countries.length === 0}>
      {countries.map((c) => (
        <tr key={c.id}>
          <td><Link href={`/pays/${c.id}`} prefetch={false}>{c.name}</Link></td>
          <td>{c.isoCode}</td>
          <td>{c.currencyCode}</td>
          <td>{c.timezone}</td>
          <td><OpenClosedBadge status={c.status} /></td>
          <td className="num">{c._count?.cities ?? '—'}</td>
          <td className="num">{c._count?.corridors ?? '—'}</td>
        </tr>
      ))}
    </Table>
  );
}

export function CityTable({ cities, setStatus }: { cities: CityRow[]; setStatus: Action }) {
  return (
    <Table head={['Ville', 'Position', 'Statut', 'Action']} empty={cities.length === 0}>
      {cities.map((c) => (
        <tr key={c.id}>
          <td>{c.name}</td>
          <td className="small">{c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}</td>
          <td><OpenClosedBadge status={c.status} /></td>
          <td>
            <ConfirmDialog
              trigger={c.status === 'ACTIVE' ? 'Fermer' : 'Rouvrir'}
              title={`${c.status === 'ACTIVE' ? 'Fermer' : 'Rouvrir'} la ville ${c.name}`}
              variant={c.status === 'ACTIVE' ? 'danger' : 'primary'}
              confirmLabel={c.status === 'ACTIVE' ? 'Fermer la ville' : 'Rouvrir la ville'}
              action={setStatus}
              fields={{ id: c.id, countryId: c.countryId, status: c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }}
              reasonRule={REASON_RULES.review}
              consequence={c.status === 'ACTIVE' ? <p>Les corridors qui passent par cette ville ne pourront plus être ouverts tant qu’elle reste fermée.</p> : <p>La ville redevient disponible pour les corridors.</p>}
            />
          </td>
        </tr>
      ))}
    </Table>
  );
}

export function CorridorTable({ rows, countryNames }: { rows: CorridorRow[]; countryNames: Record<string, string> }) {
  return (
    <Table head={['Départ → arrivée', 'Pays', 'Plafond de prix', 'Statut']} empty={rows.length === 0}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td><Link href={`/corridors/${r.id}?pays=${r.countryId}`} prefetch={false}>{r.originCity.name} → {r.destinationCity.name}</Link></td>
          <td>{countryNames[r.countryId] ?? '—'}</td>
          <td className="num">{r.maxFareXof === null ? 'Aucun plafond' : formatXof(r.maxFareXof)}</td>
          <td><OpenClosedBadge status={r.status} /></td>
        </tr>
      ))}
    </Table>
  );
}

// ------------------------------------------------ historique des versions

const VERSION_TONE: Record<VersionState, 'ok' | 'warn' | 'neutral'> = { IN_FORCE: 'ok', SCHEDULED: 'warn', PAST: 'neutral' };
const author = (id: string | null) => (id ? <Link href={`/users/${id}`} prefetch={false}>{id.slice(0, 8)}…</Link> : 'Système');

function StateBadge({ state }: { state: VersionState }) {
  return <span className={`badge ${VERSION_TONE[state]}`}>{VERSION_STATE_LABELS[state]}</span>;
}

/** Historique en lecture seule : aucune version ne se modifie ni ne se supprime. */
export function CommissionHistory({ versions, now = new Date() }: { versions: CommissionVersion[]; now?: Date }) {
  const states = versionStates(versions, now);
  return (
    <Table head={['Version', 'Statut', 'Date d’effet', 'Auteur', 'Motif', 'Mode', 'Valeur', 'Payée par']} empty={versions.length === 0}>
      {sortedVersions(versions).map((v) => (
        <tr key={v.id}>
          <td className="num">{v.version}</td>
          <td><StateBadge state={states.get(v.version) ?? 'PAST'} /></td>
          <td>{formatDateTime(v.effectiveFrom)}</td>
          <td className="small">{author(v.createdBy)}</td>
          <td className="wide-cell">{v.reason ?? '—'}</td>
          <td>{v.mode === 'PERCENT' ? 'Pourcentage' : 'Fixe'}</td>
          <td className="num">{v.mode === 'PERCENT' ? `${v.value} %` : formatXof(v.value)}</td>
          <td>{v.chargedTo === 'DRIVER' ? 'Conducteur' : 'Passager'}</td>
        </tr>
      ))}
    </Table>
  );
}

/** Paliers dépliables (élément `details` natif : clavier et lecteurs d'écran compris). */
export function CancellationHistory({ versions, now = new Date() }: { versions: CancellationVersion[]; now?: Date }) {
  const states = versionStates(versions, now);
  return (
    <Table head={['Version', 'Statut', 'Date d’effet', 'Auteur', 'Motif', 'Paliers']} empty={versions.length === 0}>
      {sortedVersions(versions).map((v) => (
        <tr key={v.id}>
          <td className="num">{v.version}</td>
          <td><StateBadge state={states.get(v.version) ?? 'PAST'} /></td>
          <td>{formatDateTime(v.effectiveFrom)}</td>
          <td className="small">{author(v.createdBy)}</td>
          <td className="wide-cell">{v.reason ?? '—'}</td>
          <td>
            <details>
              <summary>{v.tiers.length} palier{v.tiers.length > 1 ? 's' : ''}</summary>
              <ul>{tierLines(v.tiers).map((l) => <li key={l}>{l}</li>)}</ul>
            </details>
          </td>
        </tr>
      ))}
    </Table>
  );
}

export const VERSION_TABS = [
  { href: '/finance/commission/versions', label: 'Commission' },
  { href: '/finance/annulation/versions', label: 'Annulation' },
];

// -------------------------------------------- règles figées d'une réservation (A21)

const BOOKING_MODE_LABELS: Record<string, string> = { AUTOMATIC: 'Acceptation automatique', MANUAL: 'Sur validation du conducteur' };
const NOT_FROZEN = <span className="muted">Réservation antérieure à ce champ</span>;

export interface FrozenRules {
  currencyCode?: string | null;
  commissionVersion?: number | null;
  cancellationVersion?: number | null;
  bookingMode?: string | null;
}

/** Version figée : `0` = valeur par défaut du code (aucune version publiée à la création de la réservation). */
function versionCell(version: number, href: string) {
  return version === 0
    ? <span>Valeur par défaut du code · <Link href={href} prefetch={false}>historique</Link></span>
    : <span>Version {version} · <Link href={href} prefetch={false}>historique</Link></span>;
}

/** Règles appliquées à la réservation au moment de l'acceptation, telles que figées par l'API. */
export function FrozenRulesView({ rules }: { rules: FrozenRules }) {
  return (
    <KeyValue
      items={[
        ['Version de commission', rules.commissionVersion != null ? versionCell(rules.commissionVersion, '/finance/commission/versions') : '—'],
        ['Version d’annulation', rules.cancellationVersion != null ? versionCell(rules.cancellationVersion, '/finance/annulation/versions') : '—'],
        ['Devise', rules.currencyCode ?? '—'],
        ['Mode de réservation', rules.bookingMode ? BOOKING_MODE_LABELS[rules.bookingMode] ?? rules.bookingMode : NOT_FROZEN],
      ]}
    />
  );
}

// ------------------------------------------------------------ formulaire pays


function timezones(): string[] {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf('timeZone');
  } catch {
    return ['Africa/Porto-Novo'];
  }
}

/** Champs d'un pays. Le code ISO n'est choisi qu'à la création (l'API ne le modifie pas). */
export function CountryFields({ country }: { country?: CountryRow }) {
  return (
    <>
      <div className="row">
        <label>
          Nom
          <input name="name" required maxLength={80} defaultValue={country?.name} />
        </label>
        <label>
          Code ISO
          {country ? <input name="isoCode" defaultValue={country.isoCode} readOnly aria-readonly /> : <input name="isoCode" required pattern="[A-Za-z]{2}" maxLength={2} placeholder="BJ" />}
        </label>
        <label>
          Devise
          <select name="currencyCode" defaultValue={country?.currencyCode ?? 'XOF'}>
            {ZERO_DECIMAL_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>
          Fuseau horaire
          <input name="timezone" required list="fuseaux" maxLength={64} defaultValue={country?.timezone ?? 'Africa/Porto-Novo'} />
          <datalist id="fuseaux">{timezones().map((z) => <option key={z} value={z} />)}</datalist>
        </label>
      </div>
      <p className="muted small">Seules les devises sans décimale sont gérées. La devise ne peut plus changer une fois des trajets créés dans le pays.</p>
    </>
  );
}

// ------------------------------------------------------ réglages par pays


/** Valeur en vigueur, valeur par défaut du serveur et origine d'un réglage (`GET …/settings/effective`). */
export function SettingStatus({ def, entry, updatedAt }: { def: CountrySettingDef; entry: { value: unknown; default: unknown; origin: string } | undefined; updatedAt?: string }) {
  if (!entry) return <p className="muted">Valeur en vigueur indisponible.</p>;
  return (
    <KeyValue
      items={[
        ['Valeur en vigueur', describeSettingValue(def.key, entry.value)],
        ['Valeur par défaut du serveur', describeSettingValue(def.key, entry.default)],
        ['Origine', `${settingOriginLabel(entry.origin)}${entry.origin === 'country' && updatedAt ? ` · modifié le ${formatDateTime(updatedAt)}` : ''}`],
      ]}
    />
  );
}

/** Champs de saisie d'un réglage de pays (dans la confirmation, avec le motif). */
export function SettingFields({ def, value }: { def: CountrySettingDef; value: unknown }) {
  if (def.key === 'fare.cap') {
    const v = (value ?? {}) as { enabled?: boolean; perKmXof?: number | null; marginPct?: number };
    return (
      <>
        <label>
          Plafond de prix activé
          <select name="enabled" defaultValue={v.enabled ? 'true' : 'false'}>
            <option value="true">Oui</option>
            <option value="false">Non</option>
          </select>
        </label>
        <label>
          Prix maximum au km (FCFA, vide = aucun)
          <input name="perKmXof" type="number" min={1} max={10000} step={1} defaultValue={v.perKmXof ?? ''} />
        </label>
        <label>
          Marge tolérée (%)
          <input name="marginPct" type="number" min={0} max={200} step={1} defaultValue={v.marginPct ?? 0} required />
        </label>
      </>
    );
  }
  if (def.key === 'corridors.required') {
    return (
      <label>
        {def.label}
        <select name="value" defaultValue={value ? 'true' : 'false'}>
          <option value="true">Oui</option>
          <option value="false">Non</option>
        </select>
      </label>
    );
  }
  const bounds: Record<string, [number, number]> = { 'corridors.radiusKm': [2, 100], 'limits.tripsPer24h': [1, 50], 'booking.responseHours': [1, 72] };
  const [min, max] = bounds[def.key] ?? [0, 1000];
  return (
    <label>
      {def.label}
      <input name="value" type="number" inputMode="numeric" min={min} max={max} step={1} defaultValue={typeof value === 'number' ? value : undefined} required />
    </label>
  );
}
