import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AdminSettingsService, SETTING_SCHEMAS } from './admin-settings.service';

function build(over: { superCount?: number; target?: any; user?: any } = {}) {
  const prisma: any = {
    setting: { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
    user: { findUnique: jest.fn().mockResolvedValue(over.user ?? { status: 'ACTIVE' }) },
    adminRole: {
      findUnique: jest.fn().mockResolvedValue(over.target === undefined ? { role: 'SUPER_ADMIN' } : over.target),
      count: jest.fn().mockResolvedValue(over.superCount ?? 2),
      upsert: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn().mockResolvedValue([{ userId: 'u', role: 'SUPPORT', user: { firstName: 'A', phone: '+22997123456' } }]),
    },
  };
  const settings: any = { set: jest.fn() };
  const audit: any = { record: jest.fn() };
  return { service: new AdminSettingsService(prisma, settings, audit), prisma, settings, audit };
}

const why = 'raison valable';

describe('AdminSettingsService.set : bornes resserrées', () => {
  it.each([
    ['identity.rejectedPurgeDays', 91],
    ['abuse', { cancelRate: 0.95 }],
    ['abuse', { passengersPerDay: 41 }],
    ['abuse', { tripsPer7d: 101 }],
    ['emergency.numbers', []],
    ['emergency.numbers', [{ label: 'x', number: '12' }]],
    ['emergency.numbers', [{ label: 'x', number: '1234567890123456' }]],
    ['emergency.numbers', [{ label: 'x', number: '+22 97' }]],
  ])('refuse %s = %j', async (key, value) => {
    const { service, settings } = build();
    await expect(service.set('adm', key as string, value, why)).rejects.toBeInstanceOf(BadRequestException);
    expect(settings.set).not.toHaveBeenCalled();
  });

  it('accepte les valeurs raisonnables', async () => {
    const { service } = build();
    await expect(service.set('adm', 'identity.rejectedPurgeDays', 90, why)).resolves.toBeDefined();
    await expect(service.set('adm', 'abuse', { cancelRate: 0.9, passengersPerDay: 40, tripsPer7d: 100 }, why)).resolves.toBeDefined();
    await expect(service.set('adm', 'emergency.numbers', [{ label: 'Police', number: '117' }], why)).resolves.toBeDefined();
  });

  it('ne traite pas les propriétés héritées d’Object comme des clés connues', async () => {
    const { service } = build();
    for (const key of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      await expect(service.set('adm', key, 1, why)).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(Object.keys(SETTING_SCHEMAS)).not.toContain('toString');
  });
});

describe('AdminSettingsService.grant / roles', () => {
  it('interdit de se rétrograder soi-même', async () => {
    const { service, prisma } = build();
    await expect(service.grant('root', 'root', 'SUPPORT')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.adminRole.upsert).not.toHaveBeenCalled();
  });

  it('interdit de rétrograder le dernier super-administrateur', async () => {
    const { service, prisma } = build({ superCount: 1 });
    await expect(service.grant('root', 'autre', 'SUPPORT')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.adminRole.upsert).not.toHaveBeenCalled();
  });

  it('permet de rétrograder un super-administrateur quand il en reste un autre', async () => {
    const { service, prisma } = build({ superCount: 2 });
    await service.grant('root', 'autre', 'SUPPORT');
    expect(prisma.adminRole.upsert).toHaveBeenCalled();
  });

  it('permet de nommer un nouveau rôle (pas de rôle existant)', async () => {
    const { service, prisma } = build({ target: null });
    await service.grant('root', 'nouveau', 'SUPPORT');
    expect(prisma.adminRole.upsert).toHaveBeenCalled();
  });

  it('masque les numéros de téléphone dans la liste des rôles', async () => {
    const { service } = build();
    const res: any = await service.roles();
    expect(res[0].user.phone).not.toContain('97123456');
  });
});
