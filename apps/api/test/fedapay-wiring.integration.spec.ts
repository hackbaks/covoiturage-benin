import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/prisma/prisma.service';
import { PrismaModule } from '../src/prisma/prisma.module';
import { validateEnv } from '../src/config/env';
import { buildPaymentProvider } from '../src/payments/provider.setup';
import { FedaPayPaymentProvider } from '../src/payments/fedapay/fedapay.provider';
import { PrismaOperationStore } from '../src/payments/fedapay/prisma-operation-store';

const run = process.env.RUN_DB_TESTS ? describe : describe.skip;

run('FedaPay : câblage Nest et mémoire des opérations (base réelle)', () => {
  let prisma: PrismaService;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [PrismaModule] }).compile();
    prisma = mod.get(PrismaService);
  });
  afterAll(async () => {
    await prisma.providerOperation.deleteMany({ where: { key: { startsWith: 'test:' } } });
    await prisma.$disconnect();
  });

  it('la mémoire enregistre une clé une seule fois et ne la modifie jamais', async () => {
    const store = new PrismaOperationStore(prisma);
    expect(await store.get('test:charge:k1')).toBeNull();
    await store.save('test:charge:k1', 'CHARGE', '100');
    await store.save('test:charge:k1', 'CHARGE', '999'); // rejeu concurrent : sans effet
    expect(await store.get('test:charge:k1')).toBe('100');
  });

  it('50 enregistrements simultanés de la même clé : une seule ligne, première valeur conservée', async () => {
    const store = new PrismaOperationStore(prisma);
    await Promise.all(Array.from({ length: 50 }, (_, i) => store.save('test:charge:race', 'CHARGE', String(i + 1)).catch(() => undefined)));
    const rows = await prisma.providerOperation.findMany({ where: { key: 'test:charge:race' } });
    expect(rows).toHaveLength(1);
    expect(await store.get('test:charge:race')).toBe(rows[0].providerId);
  });

  const baseEnv = { DATABASE_URL: process.env.DATABASE_URL, REDIS_URL: 'redis://localhost:6379', JWT_ACCESS_SECRET: 'a'.repeat(32), JWT_REFRESH_SECRET: 'b'.repeat(32) };
  const config = (env: Record<string, unknown>) => { const v = validateEnv({ ...baseEnv, ...env }) as unknown as Record<string, unknown>; return { get: (k: string) => v[k] } as never; };

  it('la configuration FedaPay construit le connecteur FedaPay, avec sa mémoire en base', () => {
    const provider = buildPaymentProvider(config({ PAYMENT_PROVIDER: 'fedapay', FEDAPAY_SECRET_KEY: 'sk_test_x', FEDAPAY_WEBHOOK_SECRET: 'wh_x' }), prisma);
    expect(provider).toBeInstanceOf(FedaPayPaymentProvider);
    expect(provider.name).toBe('fedapay');
  });

  it('la configuration par défaut construit le paiement simulé ; un connecteur non écrit refuse de démarrer', () => {
    expect(buildPaymentProvider(config({}), prisma).name).toBe('stub');
    expect(() => buildPaymentProvider(config({ PAYMENT_PROVIDER: 'mtn' }), prisma)).toThrow('pas encore implémenté');
  });
});
