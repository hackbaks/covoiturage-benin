import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { TripListQueryDto, splitList } from './trip-lifecycle.controller';

const check = async (query: Record<string, unknown>) => {
  const dto = plainToInstance(TripListQueryDto, query);
  return { dto, errors: await validate(dto, { whitelist: true, forbidNonWhitelisted: true }) };
};

describe('splitList', () => {
  it.each([
    ['DRIVER', ['DRIVER']],
    ['DRIVER,ADMIN', ['DRIVER', 'ADMIN']],
    [['DRIVER', 'ADMIN'], ['DRIVER', 'ADMIN']],
    [['DRIVER,ADMIN', 'ADMIN'], ['DRIVER', 'ADMIN']],
    [' DRIVER , ADMIN,', ['DRIVER', 'ADMIN']],
    ['', []],
  ])('%j', (value, expected) => expect(splitList({ value })).toEqual(expected));
  it('laisse passer l’absence de valeur', () => expect(splitList({ value: undefined })).toBeUndefined());
});

describe('TripListQueryDto.cancelReason', () => {
  it('est facultatif', async () => {
    const { dto, errors } = await check({ status: 'CANCELLED' });
    expect(errors).toEqual([]);
    expect(dto.cancelReason).toBeUndefined();
  });
  it('accepte une cause, une liste séparée par des virgules ou un paramètre répété', async () => {
    for (const [value, expected] of [
      ['DRIVER_SUSPENDED', ['DRIVER_SUSPENDED']],
      ['DRIVER,DOCUMENT_EXPIRED,ADMIN', ['DRIVER', 'DOCUMENT_EXPIRED', 'ADMIN']],
      [['DRIVER', 'ADMIN'], ['DRIVER', 'ADMIN']],
    ] as const) {
      const { dto, errors } = await check({ cancelReason: value });
      expect(errors).toEqual([]);
      expect(dto.cancelReason).toEqual(expected);
    }
  });
  it('refuse une cause inconnue, la casse approximative et une valeur vide', async () => {
    for (const value of ['PASSENGER', 'driver', 'DRIVER,NOPE', ['ADMIN', 'X'], '', ',']) {
      expect((await check({ cancelReason: value })).errors).not.toEqual([]);
    }
  });
});
