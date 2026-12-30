import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash('Admin123!', 10);
  await prisma.user.upsert({
    where: { email: 'admin@kadastr.local' },
    update: {},
    create: {
      email: 'admin@kadastr.local',
      name: 'Администратор',
      password: adminPassword,
      role: Role.ADMIN,
    },
  });
  console.log('Сид готов: admin@kadastr.local / Admin123!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
