import { blurCoord, decodePolyline, haversineM, simplify, toLineStringEwkt } from './geo';

describe('haversineM', () => {
  it('Cotonou → Porto-Novo ≈ 28 km à vol d’oiseau', () => {
    const d = haversineM({ lat: 6.3703, lng: 2.3912 }, { lat: 6.4969, lng: 2.6289 });
    expect(d).toBeGreaterThan(27_000);
    expect(d).toBeLessThan(31_000);
  });
  it('vaut 0 pour le même point', () => {
    expect(haversineM({ lat: 1, lng: 1 }, { lat: 1, lng: 1 })).toBe(0);
  });
});

describe('decodePolyline', () => {
  it('décode l’exemple officiel de la documentation Google', () => {
    const pts = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(pts).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });
});

describe('blurCoord', () => {
  it('masque l’adresse exacte (≈ 110 m) sans changer de quartier', () => {
    expect(blurCoord(6.373512)).toBe(6.374);
    expect(Math.abs(blurCoord(2.395547) - 2.395547)).toBeLessThan(0.0006);
  });
});

describe('simplify / toLineStringEwkt', () => {
  it('garde premier et dernier points', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ lat: i / 1000, lng: i / 1000 }));
    const s = simplify(pts, 100);
    expect(s.length).toBeLessThanOrEqual(101);
    expect(s[0]).toBe(pts[0]);
    expect(s[s.length - 1]).toBe(pts[999]);
  });
  it('écrit longitude puis latitude', () => {
    expect(toLineStringEwkt([{ lat: 6.4, lng: 2.4 }, { lat: 6.5, lng: 2.6 }])).toBe('SRID=4326;LINESTRING(2.4 6.4, 2.6 6.5)');
  });
});
