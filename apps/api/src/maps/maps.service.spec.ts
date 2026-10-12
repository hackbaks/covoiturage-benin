import { MapsService } from './maps.service';
import { StubMapsProvider } from './stub.provider';

describe('MapsService (cache)', () => {
  it('ne rappelle pas le fournisseur pour un itinéraire identique', async () => {
    const provider = new StubMapsProvider();
    const spy = jest.spyOn(provider, 'route');
    const service = new MapsService(provider);
    const a = { lat: 6.3703, lng: 2.3912 };
    const b = { lat: 6.4969, lng: 2.6289 };
    await service.route(a, b);
    await service.route({ lat: 6.37030004, lng: 2.39120004 }, b); // même point à ~0,5 m près
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('met aussi en cache l’absence de résultat de géocodage', async () => {
    const provider = new StubMapsProvider();
    const spy = jest.spyOn(provider, 'geocode');
    const service = new MapsService(provider);
    expect(await service.geocode('Introuvable')).toBeNull();
    expect(await service.geocode(' introuvable ')).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('MapsService autocomplete', () => {
  it('met en cache les suggestions (casse et espaces ignorés)', async () => {
    const provider = new StubMapsProvider();
    const spy = jest.spyOn(provider, 'autocomplete');
    const service = new MapsService(provider);
    await service.autocomplete('Coto');
    await service.autocomplete(' coto ');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('StubMapsProvider', () => {
  it('trouve Porto-Novo sans tenir compte des accents ni de la casse', async () => {
    const res = await new StubMapsProvider().autocomplete('PORTO');
    expect(res[0].label).toBe('Porto-Novo');
    expect((await new StubMapsProvider().autocomplete('seme'))[0].label).toBe('Sèmè-Podji');
  });
});
