import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';

const controller = (queryRaw: () => Promise<unknown>) => new HealthController({ $queryRaw: queryRaw } as never);

describe('HealthController', () => {
  it('live répond sans toucher la base', () => {
    expect(controller(() => Promise.reject(new Error('down'))).live()).toEqual({ status: 'ok' });
  });

  it('ready est ok quand la base répond', async () => {
    await expect(controller(async () => [{ '?column?': 1 }]).ready()).resolves.toEqual({ status: 'ok', database: 'up' });
  });

  it('ready renvoie 503 quand la base est injoignable', async () => {
    await expect(controller(() => Promise.reject(new Error('down'))).ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('check reste en 200 avec le détail', async () => {
    const res = await controller(() => Promise.reject(new Error('down'))).check();
    expect(res).toMatchObject({ status: 'degraded', database: 'down' });
  });
});
