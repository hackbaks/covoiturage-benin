import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TripSearchQueryDto, toSearchParams } from './search-query.dto';

const base = { originLat: '6.37', originLng: '2.39', destLat: '6.49', destLng: '2.62' };
const parse = (o: Record<string, unknown>) => plainToInstance(TripSearchQueryDto, { ...base, ...o });

describe('requête de recherche étendue', () => {
  it('convertit les paramètres texte et applique les valeurs par défaut', () => {
    const q = parse({ departAt: '2026-10-13T08:00:00Z', verifiedOnly: 'true', minRating: '4', sort: 'price' });
    const p = toSearchParams(q);
    expect(p).toMatchObject({ seats: 1, windowMin: 60, maxWalkM: 1500, originRadiusM: 1500, verifiedOnly: true, minRating: 4, sort: 'price' });
    expect(p.departAt.toISOString()).toBe('2026-10-13T08:00:00.000Z');
  });

  it('transforme une plage horaire en milieu ± demi-durée', () => {
    const p = toSearchParams(parse({ departFrom: '2026-10-13T07:00:00Z', departTo: '2026-10-13T09:00:00Z' }));
    expect(p.departAt.toISOString()).toBe('2026-10-13T08:00:00.000Z');
    expect(p.windowMin).toBe(60);
  });

  it('le plus grand rayon sert de tolérance de marche', () => {
    const p = toSearchParams(parse({ departAt: '2026-10-13T08:00:00Z', originRadiusM: '800', destRadiusM: '3000' }));
    expect(p).toMatchObject({ originRadiusM: 800, destRadiusM: 3000, maxWalkM: 3000 });
  });

  it.each([
    ['plage inversée', { departFrom: '2026-10-13T09:00:00Z', departTo: '2026-10-13T07:00:00Z' }],
    ['plage de plus de 24 h', { departFrom: '2026-10-13T00:00:00Z', departTo: '2026-10-14T06:00:00Z' }],
    ['plage incomplète', { departFrom: '2026-10-13T07:00:00Z' }],
    ['aucune heure', {}],
    ['prix min > max', { departAt: '2026-10-13T08:00:00Z', minFareXof: '5000', maxFareXof: '100' }],
  ])('refuse : %s', (_name, extra) => {
    expect(() => toSearchParams(parse(extra))).toThrow(BadRequestException);
  });

  it('valide les types et bornes', async () => {
    const ok = await validate(parse({ departAt: '2026-10-13T08:00:00Z', minRating: '4.5', sort: 'time' }));
    expect(ok).toHaveLength(0);
    for (const bad of [{ minRating: '9' }, { sort: 'hasard' }, { seats: '9' }, { originRadiusM: '10' }, { verifiedOnly: 'peut-être' }]) {
      expect((await validate(parse({ departAt: '2026-10-13T08:00:00Z', ...bad }))).length).toBeGreaterThan(0);
    }
  });
});
