import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  // Create admin user
  const adminPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@better.app' },
    update: {},
    create: {
      name: 'Admin User',
      email: 'admin@better.app',
      phone: '+221771234567',
      password: adminPassword,
      role: 'ADMIN',
      isEmailVerified: true,
      isActive: true,
      wallet: {
        create: {
          balance: BigInt(1000000),
        },
      },
    },
  });
  console.log('✓ Admin user created:', admin.email);

  // Create sample bettor users
  const bettor1Password = await bcrypt.hash('bettor123', 10);
  const bettor1 = await prisma.user.upsert({
    where: { email: 'bettor1@better.app' },
    update: {},
    create: {
      name: 'Bettor One',
      email: 'bettor1@better.app',
      phone: '+221771234568',
      password: bettor1Password,
      role: 'BETTOR',
      isEmailVerified: true,
      isActive: true,
      wallet: {
        create: {
          balance: BigInt(50000),
        },
      },
    },
  });
  console.log('✓ Bettor 1 created:', bettor1.email);

  const bettor2Password = await bcrypt.hash('bettor123', 10);
  const bettor2 = await prisma.user.upsert({
    where: { email: 'bettor2@better.app' },
    update: {},
    create: {
      name: 'Bettor Two',
      email: 'bettor2@better.app',
      phone: '+221771234569',
      password: bettor2Password,
      role: 'BETTOR',
      isEmailVerified: true,
      isActive: true,
      wallet: {
        create: {
          balance: BigInt(30000),
        },
      },
    },
  });
  console.log('✓ Bettor 2 created:', bettor2.email);

  // Create sample fighters
  const fighter1 = await prisma.fighter.upsert({
    where: { id: 'fighter1' },
    update: {},
    create: {
      id: 'fighter1',
      name: 'Modou Lo',
      nickname: 'The Lion',
      stable: 'Gouye Gui',
      nationality: 'Senegal',
      weight: 95.5,
      height: 1.85,
      wins: 45,
      losses: 5,
      draws: 2,
    },
  });
  console.log('✓ Fighter 1 created:', fighter1.name);

  const fighter2 = await prisma.fighter.upsert({
    where: { id: 'fighter2' },
    update: {},
    create: {
      id: 'fighter2',
      name: 'Balla Gaye 2',
      nickname: 'The King',
      stable: 'Toure',
      nationality: 'Senegal',
      weight: 92.0,
      height: 1.82,
      wins: 52,
      losses: 3,
      draws: 1,
    },
  });
  console.log('✓ Fighter 2 created:', fighter2.name);

  const fighter3 = await prisma.fighter.upsert({
    where: { id: 'fighter3' },
    update: {},
    create: {
      id: 'fighter3',
      name: 'Ama Baldé',
      nickname: 'The Champion',
      stable: 'Darou',
      nationality: 'Senegal',
      weight: 89.0,
      height: 1.78,
      wins: 38,
      losses: 8,
      draws: 3,
    },
  });
  console.log('✓ Fighter 3 created:', fighter3.name);

  // Create sample fights
  const fight1 = await prisma.fight.upsert({
    where: { id: 'fight1' },
    update: {},
    create: {
      id: 'fight1',
      title: 'Modou Lo vs Balla Gaye 2',
      description: 'Epic battle between two legends',
      location: 'Arène Nationale, Dakar',
      scheduledAt: new Date('2025-12-20T19:00:00Z'),
      status: 'SCHEDULED',
      popularity: 1000,
      fighterAId: fighter1.id,
      fighterBId: fighter2.id,
    },
  });
  console.log('✓ Fight 1 created:', fight1.title);

  const fight2 = await prisma.fight.upsert({
    where: { id: 'fight2' },
    update: {},
    create: {
      id: 'fight2',
      title: 'Ama Baldé vs Modou Lo',
      description: 'The comeback fight',
      location: 'Arène Nationale, Dakar',
      scheduledAt: new Date('2026-01-10T19:00:00Z'),
      status: 'SCHEDULED',
      popularity: 800,
      fighterAId: fighter3.id,
      fighterBId: fighter1.id,
    },
  });
  console.log('✓ Fight 2 created:', fight2.title);

  console.log('✓ Seed completed successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
