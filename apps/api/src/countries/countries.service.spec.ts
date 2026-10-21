import { NotFoundException } from '@nestjs/common';
import { DEFAULT_DOCUMENT_REQUIREMENTS } from '../drivers/document-requirements';
import { CountriesService } from './countries.service';

function make(country: unknown = { id: 'c1', currencyCode: 'XOF' }) {
  const prisma: any = { country: { findUnique: jest.fn().mockResolvedValue(country) } };
  const settings: any = {
    fareCap: jest.fn().mockResolvedValue({ enabled: true, perKmXof: 150, marginPct: 10 }),
    corridorsRequired: jest.fn().mockResolvedValue(true),
    documentRequirements: jest.fn().mockResolvedValue({ ...DEFAULT_DOCUMENT_REQUIREMENTS, version: 3, extra: 'jamais publié' }),
  };
  return { service: new CountriesService(prisma, settings, {} as any), settings };
}

describe('CountriesService.farePolicyView', () => {
  it('garde les champs de farePolicy et ajoute corridorsRequired et currencyCode', async () => {
    const { service, settings } = make({ id: 'c1', currencyCode: 'XOF' });
    const view = await service.farePolicyView('c1');
    expect(view).toEqual({ enabled: true, perKmXof: 150, marginPct: 10, corridorsRequired: true, currencyCode: 'XOF' });
    expect(settings.corridorsRequired).toHaveBeenCalledWith('c1');
    // Les anciens champs restent identiques à ceux de farePolicy().
    expect(await service.farePolicy('c1')).toEqual({ enabled: true, perKmXof: 150, marginPct: 10 });
  });
  it('404 pour un pays inconnu', async () => {
    await expect(make(null).service.farePolicyView('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CountriesService.documentRequirements', () => {
  it('renvoie exactement version, driver, vehicle et expiryRequired', async () => {
    const r = await make().service.documentRequirements('c1');
    expect(Object.keys(r).sort()).toEqual(['driver', 'expiryRequired', 'vehicle', 'version']);
    expect(r.version).toBe(3);
    expect(r.driver).toEqual(DEFAULT_DOCUMENT_REQUIREMENTS.driver);
  });
  it('404 pour un pays inconnu', async () => {
    await expect(make(null).service.documentRequirements('x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
