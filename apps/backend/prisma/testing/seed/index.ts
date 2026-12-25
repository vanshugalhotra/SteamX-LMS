/** Runs the fixed manual-testing seed against an empty development database only. */
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../../../src/generated/prisma/client.js';
import { seedAssets } from './assets.js';
import { seedAssignments } from './assignments.js';
import { archiveReleasedLesson, seedCurriculum } from './curriculum.js';
import { closeDeliveries, seedDeliveries } from './deliveries.js';
import { deactivateAccounts, DEV_PASSWORD, seedIdentity, type LoginRow } from './identity.js';
import { loadSeedDates, type Tx } from './support.js';

const SEED_TIMEOUT_MS = 120_000;

function assertSafeTarget(): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the testing seed when NODE_ENV=production.');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required; set it to a development database.');
  }

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must point to PostgreSQL.');
  }

  const databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (/(^|[_.-])test/i.test(databaseName)) {
    throw new Error('Refusing to seed a test database; point DATABASE_URL at a dev database.');
  }
  return databaseUrl;
}

async function assertEmptyDatabase(prisma: PrismaClient): Promise<void> {
  const [schools, users, courses, assets, subscriptions, deliveries] = await Promise.all([
    prisma.school.count(),
    prisma.user.count(),
    prisma.course.count(),
    prisma.asset.count(),
    prisma.subscription.count(),
    prisma.delivery.count(),
  ]);
  if (schools + users + courses + assets + subscriptions + deliveries > 0) {
    throw new Error(
      'The development database already contains application data. Reset it before seeding.',
    );
  }
}

/** Final states come last: the DB rejects new learning data on closed deliveries, terms and accounts. */
async function seedAll(tx: Tx): Promise<LoginRow[]> {
  const dates = await loadSeedDates(tx);
  const logins = await seedIdentity(tx);
  await seedAssets(tx);
  await seedCurriculum(tx);
  await seedDeliveries(tx, dates);
  await seedAssignments(tx, dates);

  await closeDeliveries(tx, dates);
  await archiveReleasedLesson(tx);
  await deactivateAccounts(tx);
  return logins;
}

async function main(): Promise<void> {
  const connectionString = assertSafeTarget();
  const pool = new Pool({ connectionString, application_name: 'steamx-dev-seed' });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    await prisma.$connect();
    await assertEmptyDatabase(prisma);
    // One transaction: a failed run leaves the database empty and ready for another try.
    const logins = await prisma.$transaction(seedAll, { timeout: SEED_TIMEOUT_MS });

    console.log('\nDevelopment seed complete.');
    console.log(`Shared development password: ${DEV_PASSWORD}`);
    console.table(logins);
    console.log('What each record is for: docs/testing/testing-seed-data.md');
  } finally {
    try {
      await prisma.$disconnect();
    } finally {
      await pool.end();
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`Development seed failed: ${message}`);
  process.exitCode = 1;
});
