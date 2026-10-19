import { CorridorLike, decideCorridor, matchCorridor } from './corridor-rules';

const city = (lat: number, lng: number, active = true) => ({ lat, lng, active });
const COTONOU = { lat: 6.3703, lng: 2.3912 };
const PORTO_NOVO = { lat: 6.4969, lng: 2.6289 };
const PARAKOU = { lat: 9.3372, lng: 2.6303 };

const aller: CorridorLike = { id: 'cot-pn', active: true, displayOrder: 1, origin: city(COTONOU.lat, COTONOU.lng), destination: city(PORTO_NOVO.lat, PORTO_NOVO.lng) };
const retour: CorridorLike = { id: 'pn-cot', active: true, displayOrder: 2, origin: city(PORTO_NOVO.lat, PORTO_NOVO.lng), destination: city(COTONOU.lat, COTONOU.lng) };
const R = 15_000;

describe('matchCorridor', () => {
  it('trouve le corridor dans le bon sens seulement', () => {
    expect(matchCorridor([aller, retour], COTONOU, PORTO_NOVO, R)?.id).toBe('cot-pn');
    expect(matchCorridor([aller, retour], PORTO_NOVO, COTONOU, R)?.id).toBe('pn-cot');
  });

  it('tolère un point de départ proche mais pas lointain', () => {
    expect(matchCorridor([aller], { lat: 6.39, lng: 2.41 }, PORTO_NOVO, R)?.id).toBe('cot-pn');
    expect(matchCorridor([aller], PARAKOU, PORTO_NOVO, R)).toBeNull();
  });

  it('ignore un corridor fermé ou dont une ville est fermée', () => {
    expect(matchCorridor([{ ...aller, active: false }], COTONOU, PORTO_NOVO, R)).toBeNull();
    expect(matchCorridor([{ ...aller, origin: city(COTONOU.lat, COTONOU.lng, false) }], COTONOU, PORTO_NOVO, R)).toBeNull();
    expect(matchCorridor([{ ...aller, destination: city(PORTO_NOVO.lat, PORTO_NOVO.lng, false) }], COTONOU, PORTO_NOVO, R)).toBeNull();
  });

  it('choisit le plus proche, puis l’ordre d’affichage, puis l’identifiant', () => {
    const proche = { ...aller, id: 'b', displayOrder: 5 };
    const loin: CorridorLike = { ...aller, id: 'a', displayOrder: 1, origin: city(6.45, 2.45) };
    expect(matchCorridor([loin, proche], COTONOU, PORTO_NOVO, R)?.id).toBe('b');
    const x = { ...aller, id: 'x', displayOrder: 2 };
    const y = { ...aller, id: 'y', displayOrder: 1 };
    expect(matchCorridor([x, y], COTONOU, PORTO_NOVO, R)?.id).toBe('y');
    const z = { ...aller, id: 'z', displayOrder: 1 };
    expect(matchCorridor([z, y], COTONOU, PORTO_NOVO, R)?.id).toBe('y');
  });
});

describe('decideCorridor', () => {
  const base = { corridors: [aller, retour], origin: COTONOU, destination: PORTO_NOVO, radiusM: R };

  it('détecte automatiquement', () => {
    expect(decideCorridor({ ...base, required: true })).toEqual({ ok: true, corridorId: 'cot-pn' });
  });

  it('sans corridor : accepté si non obligatoire, refusé si obligatoire', () => {
    expect(decideCorridor({ ...base, destination: PARAKOU, required: false })).toEqual({ ok: true, corridorId: null });
    const r = decideCorridor({ ...base, destination: PARAKOU, required: true });
    expect(r.ok).toBe(false);
  });

  it('corridor demandé : doit exister, être ouvert et coller au trajet', () => {
    expect(decideCorridor({ ...base, requestedId: 'cot-pn', required: true })).toEqual({ ok: true, corridorId: 'cot-pn' });
    expect(decideCorridor({ ...base, requestedId: 'inconnu', required: false }).ok).toBe(false);
    expect(decideCorridor({ ...base, requestedId: 'pn-cot', required: false }).ok).toBe(false); // mauvais sens
    expect(decideCorridor({ ...base, corridors: [{ ...aller, active: false }], requestedId: 'cot-pn', required: false }).ok).toBe(false);
  });
});
