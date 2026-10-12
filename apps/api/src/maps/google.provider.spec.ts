import { ServiceUnavailableException } from '@nestjs/common';
import { GoogleMapsProvider } from './google.provider';

const ok = (body: unknown) => jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body });

describe('GoogleMapsProvider', () => {
  it('route : lit distance, durée et polyligne, avec un masque de champs minimal', async () => {
    const http = ok({ routes: [{ distanceMeters: 32100, duration: '2400s', polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' } }] });
    const r = await new GoogleMapsProvider('KEY', http as any).route({ lat: 6.37, lng: 2.39 }, { lat: 6.49, lng: 2.62 });
    expect(r.distanceM).toBe(32100);
    expect(r.durationS).toBe(2400);
    expect(r.points).toHaveLength(2);
    const init = http.mock.calls[0][1];
    expect(init.headers['X-Goog-FieldMask']).toBe('routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline');
  });

  it('autocomplete : restreint au Bénin', async () => {
    const http = ok({ suggestions: [{ placePrediction: { placeId: 'p1', text: { text: 'Cotonou, Bénin' } } }, { queryPrediction: {} }] });
    const res = await new GoogleMapsProvider('KEY', http as any).autocomplete('coto');
    expect(res).toEqual([{ label: 'Cotonou, Bénin', placeId: 'p1' }]);
    expect(JSON.parse(http.mock.calls[0][1].body).includedRegionCodes).toEqual(['bj']);
  });

  it('geocode : renvoie null sans résultat', async () => {
    expect(await new GoogleMapsProvider('KEY', ok({ results: [] }) as any).geocode('zzz')).toBeNull();
  });

  it('une erreur du fournisseur devient un 503 sans fuite de la clé', async () => {
    const http = jest.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) });
    const p = new GoogleMapsProvider('SECRET-KEY', http as any);
    const err = await p.route({ lat: 1, lng: 1 }, { lat: 2, lng: 2 }).catch((e) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    expect(JSON.stringify(err.getResponse())).not.toContain('SECRET-KEY');
  });
});
