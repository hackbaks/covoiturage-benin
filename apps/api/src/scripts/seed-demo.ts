/**
 * Données de démonstration pour le développement, les démonstrations et les tests de contrat de l'application mobile.
 *
 *   pnpm --filter @covoiturage/api seed:demo
 *
 * Crée (si absents) : un conducteur vérifié avec son véhicule, un passager, un super-administrateur, et un trajet
 * Cotonou → Porto-Novo demain à 07h30. Passe par les services de l'application : les mêmes règles s'appliquent.
 * REFUSÉ en production. Les numéros sont fictifs ; la connexion se fait par OTP comme pour tout le monde.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { TripsService } from '../trips/trips.service';

export const DEMO = {
  driver: { phone: '+22901000001', firstName: 'Kofi' },
  passenger: { phone: '+22901000002', firstName: 'Awa' },
  admin: { phone: '+22901000003', firstName: 'Admin' },
} as const;

/** Demain à 07h30 heure du Bénin (UTC+1). */
export function tomorrowMorning(now = new Date()): Date {
  const local = new Date(now.getTime() + 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 6, 30));
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('seed:demo est interdit en production.');
  process.env.JOBS_ENABLED = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const prisma = app.get(PrismaService);
    const trips = app.get(TripsService);

    const ensureUser = async (phone: string, firstName: string) => {
      const user = await prisma.user.upsert({
        where: { phone },
        update: { firstName, consentAt: new Date() },
        create: { phone, firstName, consentAt: new Date(), preferences: { create: {} } },
      });
      return user.id;
    };

    const [driverId, , adminId] = await Promise.all([
      ensureUser(DEMO.driver.phone, DEMO.driver.firstName),
      ensureUser(DEMO.passenger.phone, DEMO.passenger.firstName),
      ensureUser(DEMO.admin.phone, DEMO.admin.firstName),
    ]);
    await prisma.adminRole.upsert({ where: { userId: adminId }, update: { role: 'SUPER_ADMIN' }, create: { userId: adminId, role: 'SUPER_ADMIN' } });

    // Dossier conducteur vérifié (pièces fictives : aucun fichier réel n'est stocké).
    await prisma.driver.upsert({ where: { userId: driverId }, update: { verificationStatus: 'VERIFIED', suspended: false, suspendedFor: null }, create: { userId: driverId, verificationStatus: 'VERIFIED', verifiedAt: new Date(), verifiedPolicyVersion: 1 } });
    if ((await prisma.driverDocument.count({ where: { driverId } })) === 0) {
      const expiresAt = new Date(Date.now() + 2 * 365 * 86_400_000);
      await prisma.driverDocument.createMany({
        data: (['ID_CARD', 'DRIVING_LICENSE'] as const).map((type) => ({ driverId, type, storageKey: `demo/${driverId}/${type}`, expiresAt, status: 'VERIFIED' as const })),
      });
    }
    const vehicle =
      (await prisma.vehicle.findFirst({ where: { driverId } })) ??
      (await prisma.vehicle.create({ data: { driverId, plate: 'DEMO 0001', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3 } }));

    // Pièces du véhicule exigées pour publier (carte grise, assurance), fictives elles aussi.
    if ((await prisma.driverDocument.count({ where: { vehicleId: vehicle.id } })) === 0) {
      const expiresAt = new Date(Date.now() + 365 * 86_400_000);
      await prisma.driverDocument.createMany({
        data: [
          { driverId, vehicleId: vehicle.id, type: 'VEHICLE_REGISTRATION' as const, storageKey: `demo/${driverId}/registration`, expiresAt: null, status: 'VERIFIED' as const },
          { driverId, vehicleId: vehicle.id, type: 'INSURANCE' as const, storageKey: `demo/${driverId}/insurance`, expiresAt, status: 'VERIFIED' as const },
        ],
      });
    }

    const departureAt = tomorrowMorning();
    const exists = await prisma.trip.count({ where: { driverId, status: 'SCHEDULED', departureAt: { gte: new Date(departureAt.getTime() - 3_600_000) } } });
    if (!exists) {
      await trips.create(driverId, {
        originLabel: 'Cotonou', destinationLabel: 'Porto-Novo',
        origin: { lat: 6.3703, lng: 2.3912 }, destination: { lat: 6.4969, lng: 2.6289 },
        departureAt, seats: 3, vehicleId: vehicle.id, preexistingDeclared: true,
      });
    }
    console.log('Données de démonstration prêtes :');
    for (const [role, u] of Object.entries(DEMO)) console.log(`  ${role.padEnd(10)} ${u.phone}  (${u.firstName})`);
    console.log(`  trajet     Cotonou → Porto-Novo, ${departureAt.toISOString()}`);
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
