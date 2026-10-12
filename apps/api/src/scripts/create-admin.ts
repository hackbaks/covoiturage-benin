/**
 * Amorçage : crée (ou promeut) un super-administrateur à partir de son numéro de téléphone.
 *
 *   pnpm --filter @covoiturage/api admin:create +22901XXXXXXXX
 *
 * Le compte se connecte ensuite normalement, par OTP. Aucune clé ni mot de passe n'est créé.
 */
import { PrismaClient } from '@prisma/client';

const E164 = /^\+[1-9]\d{7,14}$/;

async function main() {
  const phone = process.argv[2]?.replace(/\s/g, '');
  if (!phone || !E164.test(phone)) {
    console.error('Usage : admin:create +22901XXXXXXXX  (format international)');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.upsert({ where: { phone }, update: {}, create: { phone, preferences: { create: {} } } });
    if (user.status !== 'ACTIVE') throw new Error(`Compte ${user.status} : impossible de lui attribuer un rôle`);
    await prisma.adminRole.upsert({ where: { userId: user.id }, update: { role: 'SUPER_ADMIN' }, create: { userId: user.id, role: 'SUPER_ADMIN' } });
    await prisma.auditLog.create({ data: { actorId: null, action: 'ADMIN_BOOTSTRAPPED', targetType: 'User', targetId: user.id } });
    console.log(`Super-administrateur : ${phone} (id ${user.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
