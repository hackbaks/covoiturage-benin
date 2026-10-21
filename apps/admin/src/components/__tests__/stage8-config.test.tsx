import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PaymentDetailView, type PaymentDetail } from '../FinanceViews';
import { CancellationForm, CommissionForm } from '../PolicyForms';
import { BlockedPreviewCounter, ChangeSummary, CorridorForm, DocumentRequirementsEditor } from '../Stage8ConfigForms';
import {
  CancellationHistory, CityTable, CommissionHistory, CorridorTable, CountryFields, CountryTable, FrozenRulesView, LoadError, SettingFields, SettingStatus,
} from '../Stage8ConfigViews';
import type { CancellationVersion, CityRow, CommissionVersion, CorridorRow, CountryRow } from '@/lib/stage8-config-api';
import { COUNTRY_SETTINGS, parsePreview, previewSentence, settingOriginLabel } from '@/lib/stage8-config-logic';

vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), useFormStatus: () => ({ pending: false }) }));

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const noop = () => {};

const bj: CountryRow = { id: 'c1', isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo', status: 'ACTIVE', _count: { cities: 12, corridors: 5 } };
const tg: CountryRow = { ...bj, id: 'c2', isoCode: 'TG', name: 'Togo', status: 'INACTIVE', _count: { cities: 0, corridors: 0 } };

describe('A1 — liste des pays', () => {
  it('affiche statut (teinte + libellé), villes et corridors', () => {
    const out = html(<CountryTable countries={[bj, tg]} />);
    expect(out).toContain('badge ok">Ouvert');
    expect(out).toContain('badge neutral">Fermé');
    expect(out).toContain('href="/pays/c1"');
    expect(out).toContain('>12<');
  });
  it('état vide et état d’erreur', () => {
    expect(html(<CountryTable countries={[]} />)).toContain('Rien à afficher');
    expect(html(<LoadError message="Le serveur est injoignable." />)).toContain('role="alert"');
  });
});

describe('A2 — formulaire pays', () => {
  it('création : code ISO saisissable, devises sans décimale seulement', () => {
    const out = html(<CountryFields />);
    expect(out).toContain('name="isoCode"');
    expect(out).not.toContain('readOnly');
    expect(out).toContain('<option value="XOF"');
    expect(out).not.toContain('value="EUR"');
    expect(out).toContain('Fuseau horaire');
  });
  it('modification : code ISO en lecture seule', () => {
    expect(html(<CountryFields country={bj} />)).toContain('readOnly');
  });
});

describe('A3 — villes', () => {
  const cities: CityRow[] = [{ id: 'v1', countryId: 'c1', name: 'Cotonou', latitude: 6.37, longitude: 2.39, status: 'ACTIVE' }];
  it('chaque ville se ferme avec un motif obligatoire (action destructrice confirmée)', () => {
    const out = html(<CityTable cities={cities} setStatus={noop} />);
    expect(out).toContain('btn danger');
    expect(out).toContain('name="reason"');
    expect(out).toContain('Cette action sera enregistrée');
  });
  it('liste vide', () => expect(html(<CityTable cities={[]} setStatus={noop} />)).toContain('Rien à afficher'));
});

describe('A4 — corridors', () => {
  const rows: CorridorRow[] = [
    { id: 'k1', countryId: 'c1', status: 'ACTIVE', displayOrder: 0, maxFareXof: 3500, originCity: { id: 'a', name: 'Cotonou', status: 'ACTIVE' }, destinationCity: { id: 'b', name: 'Parakou', status: 'ACTIVE' } },
    { id: 'k2', countryId: 'c1', status: 'INACTIVE', displayOrder: 0, maxFareXof: null, originCity: { id: 'b', name: 'Parakou', status: 'ACTIVE' }, destinationCity: { id: 'a', name: 'Cotonou', status: 'ACTIVE' } },
  ];
  it('affiche plafond, absence de plafond et statut', () => {
    const out = html(<CorridorTable rows={rows} countryNames={{ c1: 'Bénin' }} />);
    expect(out).toContain('Cotonou → Parakou');
    expect(out).toContain('Aucun plafond');
    expect(out).toContain('Fermé');
  });
  it('liste vide', () => expect(html(<CorridorTable rows={[]} countryNames={{}} />)).toContain('Rien à afficher'));
});

describe('A5 — formulaire corridor', () => {
  const cities: CityRow[] = [
    { id: 'a', countryId: 'c1', name: 'Cotonou', latitude: 0, longitude: 0, status: 'ACTIVE' },
    { id: 'b', countryId: 'c1', name: 'Parakou', latitude: 0, longitude: 0, status: 'INACTIVE' },
  ];
  const out = html(<CorridorForm cities={cities} action={noop} countryId="c1" />);
  it('explique le plafond vide, signale une ville fermée, ne montre pas l’alerte au départ', () => {
    expect(out).toContain('Laisser vide = pas de plafond sur cet axe');
    expect(out).toContain('Parakou (fermée)');
    expect(out).not.toContain('deux villes différentes');
  });
});

describe('A6 — champs de réglage', () => {
  it('chaque réglage propose un champ nommé que l’action sait lire', () => {
    for (const def of COUNTRY_SETTINGS) {
      const out = html(<SettingFields def={def} value={def.key === 'fare.cap' ? { enabled: true, perKmXof: 40, marginPct: 10 } : 5} />);
      expect(out).toMatch(def.key === 'fare.cap' ? /name="marginPct"/ : /name="value"/);
    }
  });
});

describe('A7 — pièces exigées', () => {
  const current = { version: 3, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] };
  const out = html(<DocumentRequirementsEditor current={current} action={noop} countryId="c1" />);
  it('coche la politique en vigueur et propose la version suivante', () => {
    expect(out).toContain('Publier la version 4');
    expect(out).toContain('version 3 → version 4');
    expect(out).toMatch(/checked="" value="ID_CARD"/);
  });
  it('sans changement : publication désactivée, aucun avertissement de blocage', () => {
    expect(out).toContain('Aucun changement par rapport');
    expect(out).toMatch(/<button type="button" class="btn primary" disabled/);
    expect(out).not.toContain('bloque immédiatement');
  });
  it('la confirmation exige un motif et rappelle la journalisation', () => {
    expect(out).toContain('name="reason"');
    expect(out).toContain('Cette action sera enregistrée');
  });
  it('sans politique lisible : formulaire vide, publication désactivée', () => {
    const empty = html(<DocumentRequirementsEditor current={null} action={noop} countryId="c1" />);
    expect(empty).toContain('Publier la version 1');
    expect(empty).toContain('Au moins une pièce du conducteur');
  });
});

describe('A7 — compteur de conducteurs bloqués', () => {
  const current = { version: 3, driver: ['ID_CARD'], vehicle: ['INSURANCE'], expiryRequired: [] as string[] };
  it('phrase au singulier, au pluriel et à zéro', () => {
    expect(previewSentence(12, 3)).toBe('12 conducteurs et 3 véhicules seraient bloqués.');
    expect(previewSentence(1, 0)).toBe('1 conducteur et 0 véhicule seraient bloqués.');
    expect(previewSentence(0, 0)).toBe('Aucun conducteur ni véhicule ne serait bloqué.');
  });
  it('lit la réponse du contrat et refuse une réponse mal formée', () => {
    expect(parsePreview({ blockedDrivers: 4, blockedVehicles: 2 })).toEqual({ blockedDrivers: 4, blockedVehicles: 2 });
    expect(parsePreview({ blockedDrivers: -1, blockedVehicles: 2 })).toBeNull();
    expect(parsePreview({ blockedDrivers: '4' })).toBeNull();
    expect(parsePreview(null)).toBeNull();
  });
  it('états du compteur : chargement, résultat, erreur avec relance, repos', () => {
    expect(html(<BlockedPreviewCounter state={{ status: 'loading' }} />)).toContain('Calcul du nombre');
    expect(html(<BlockedPreviewCounter state={{ status: 'ok', blockedDrivers: 5, blockedVehicles: 2 }} />)).toContain('5 conducteurs et 2 véhicules seraient bloqués.');
    const err = html(<BlockedPreviewCounter state={{ status: 'error', message: 'Serveur injoignable.' }} onRetry={noop} />);
    expect(err).toContain('role="alert"');
    expect(err).toContain('Serveur injoignable.');
    expect(err).toContain('Réessayer');
    expect(html(<BlockedPreviewCounter state={{ status: 'idle' }} />)).toBe('');
  });
  it('l’éditeur affiche le compteur et garde l’avertissement de blocage immédiat', () => {
    const out = html(<DocumentRequirementsEditor current={{ ...current, driver: [] }} action={noop} countryId="c1" initialPreview={{ status: 'ok', blockedDrivers: 7, blockedVehicles: 1 }} />);
    expect(out).toContain('7 conducteurs et 1 véhicule seraient bloqués.');
    expect(out).not.toContain('n’est pas calculé');
  });
});

describe('A6 — réglage en vigueur, défaut et origine', () => {
  const def = COUNTRY_SETTINGS.find((d) => d.key === 'limits.tripsPer24h')!;
  it('affiche valeur, défaut du serveur et origine', () => {
    const out = html(<SettingStatus def={def} entry={{ value: 8, default: 10, origin: 'country' }} updatedAt="2026-10-01T10:00:00Z" />);
    expect(out).toContain('Valeur en vigueur');
    expect(out).toContain('Valeur par défaut du serveur');
    expect(out).toContain('Réglage propre à ce pays');
    expect(out).toContain('modifié le');
    expect(out).not.toContain('non affichée');
  });
  it('origine globale ou par défaut', () => {
    expect(settingOriginLabel('global')).toBe('Réglage global (tous les pays)');
    expect(html(<SettingStatus def={def} entry={{ value: 10, default: 10, origin: 'default' }} />)).toContain('Valeur par défaut du serveur');
  });
  it('sans réponse de l’API : message clair', () => {
    expect(html(<SettingStatus def={def} entry={undefined} />)).toContain('indisponible');
  });
});

describe('A8 — historique de la commission', () => {
  const now = new Date('2026-10-20T12:00:00Z');
  const versions: CommissionVersion[] = [
    { id: '1', version: 1, mode: 'PERCENT', value: 10, chargedTo: 'DRIVER', effectiveFrom: '2026-01-01T00:00:00Z', createdBy: null, reason: 'Création', createdAt: '2026-01-01T00:00:00Z' },
    { id: '2', version: 2, mode: 'PERCENT', value: 12, chargedTo: 'PASSENGER', effectiveFrom: '2026-09-01T00:00:00Z', createdBy: 'aaaaaaaa-0000-4000-8000-000000000000', reason: 'Hausse', createdAt: '2026-08-20T00:00:00Z' },
    { id: '3', version: 3, mode: 'FIXED', value: 200, chargedTo: 'DRIVER', effectiveFrom: '2026-12-01T00:00:00Z', createdBy: null, reason: null, createdAt: '2026-10-01T00:00:00Z' },
  ];
  const out = html(<CommissionHistory versions={versions} now={now} />);
  it('badges En vigueur et Programmée, plus récente en premier, sans bouton de modification', () => {
    expect(out).toContain('badge ok">En vigueur');
    expect(out).toContain('badge warn">Programmée');
    expect(out.indexOf('<td class="num">3</td>')).toBeLessThan(out.indexOf('<td class="num">1</td>'));
    expect(out).not.toContain('<button');
  });
  it('vide', () => expect(html(<CommissionHistory versions={[]} />)).toContain('Rien à afficher'));
});

describe('A9 — historique de l’annulation', () => {
  const versions: CancellationVersion[] = [
    { id: '1', version: 1, tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 100 }], effectiveFrom: '2026-01-01T00:00:00Z', createdBy: null, reason: null, createdAt: '2026-01-01T00:00:00Z' },
  ];
  it('paliers dépliables en phrases', () => {
    const out = html(<CancellationHistory versions={versions} now={new Date('2026-10-20T12:00:00Z')} />);
    expect(out).toContain('<details>');
    expect(out).toContain('2 paliers');
    expect(out).toContain('moins de 24 h avant le départ : 0 % remboursé');
    expect(out).toContain('badge ok">En vigueur');
  });
});

describe('A19 — réglages finance', () => {
  it('commission : motif obligatoire, date d’effet, aperçu « nouvelles réservations »', () => {
    const out = html(<CommissionForm initial={{ mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }} action={noop} />);
    expect(out).toContain('name="reason"');
    expect(out).toMatch(/<input type="text" required="" minLength="5" maxLength="300" name="reason"/);
    expect(out).toContain('name="effectiveFrom"');
    expect(out).toContain('type="datetime-local"');
    expect(out).toContain('Ce qui change pour les nouvelles réservations');
    expect(out).toContain('Les réservations existantes gardent');
  });
  it('annulation : mêmes champs', () => {
    const out = html(<CancellationForm initial={{ tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 100 }] }} action={noop} />);
    expect(out).toContain('name="reason"');
    expect(out).toContain('name="effectiveFrom"');
    expect(out).toContain('Les réservations existantes gardent');
  });
  it('résumé de changement', () => {
    expect(html(<ChangeSummary before="a" after="b" unchanged={false} />)).toContain('Avant : a');
    expect(html(<ChangeSummary before="a" after="a" unchanged />)).toContain('Aucun changement');
  });
});

describe('A21 — règles figées', () => {
  const base: PaymentDetail = {
    id: 'p1', status: 'HELD', method: 'MTN_MOMO', subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2200, driverNetXof: 2000, refundedXof: 0,
    currencyCode: 'XOF', commissionVersion: 2, cancellationVersion: 3, bookingModeSnapshot: 'AUTOMATIC',
    createdAt: '2026-10-01T10:00:00Z', heldAt: null, payerId: 'u1', driverId: 'u2', refunds: [], payout: null,
    booking: { id: 'b1', seats: 1, status: 'ACCEPTED', bookingModeSnapshot: 'AUTOMATIC', commissionVersion: 2, cancellationVersion: 3, trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Parakou', departureAt: '2026-10-05T08:00:00Z', fareXof: 2000 } },
  };
  it('affiche versions, devise et mode figés renvoyés par l’API', () => {
    const out = html(<PaymentDetailView p={base} />);
    expect(out).toContain('Règles figées de cette réservation');
    expect(out).toContain('Version 2');
    expect(out).toContain('Version 3');
    expect(out).toContain('XOF');
    expect(out).toContain('Acceptation automatique');
    expect(out).toContain('href="/finance/commission/versions"');
    expect(out).not.toContain('Non communiqué');
  });
  it('version 0 = valeur par défaut du code ; mode absent = réservation antérieure', () => {
    const out = html(<FrozenRulesView rules={{ currencyCode: 'XOF', commissionVersion: 0, cancellationVersion: 0, bookingMode: null }} />);
    expect(out).toContain('Valeur par défaut du code');
    expect(out).toContain('Réservation antérieure à ce champ');
    expect(out).not.toContain('Non communiqué');
    expect(out).toContain('XOF');
  });
});
