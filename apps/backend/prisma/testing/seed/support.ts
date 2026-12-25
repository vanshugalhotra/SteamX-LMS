/** Shared seed helpers: the transaction type, stable IDs, and dates relative to the day the seed runs. */
import type { Prisma } from '../../../src/generated/prisma/client.js';

export type Tx = Prisma.TransactionClient;

const DAY_MS = 24 * 60 * 60 * 1_000;
const ACADEMIC_YEAR_START_MONTH = 3; // April, zero-based

/** Same UUID on every run, so bookmarked URLs and Postman variables survive a reseed. */
export function seedId(number: number): string {
  return `019a0000-0000-7000-8000-${number.toString().padStart(12, '0')}`;
}

export type SeedDates = {
  /** Calendar date for subscription terms, counted from the database's business_today(). */
  day(offsetDays: number): Date;
  /** Point in time, counted from now. */
  at(offsetDays: number): Date;
  /** Academic year label such as "2026-27"; -1 is the previous year. */
  academicYear(offsetYears?: number): string;
};

/** Reads business_today() so seeded terms agree with the subscription triggers near midnight IST. */
export async function loadSeedDates(tx: Tx): Promise<SeedDates> {
  const [row] = await tx.$queryRaw<{ today: string }[]>`SELECT business_today()::text AS today`;
  if (!row) {
    throw new Error('business_today() returned no row.');
  }
  const today = new Date(`${row.today}T00:00:00Z`);
  const now = Date.now();
  const startYear =
    today.getUTCFullYear() - (today.getUTCMonth() < ACADEMIC_YEAR_START_MONTH ? 1 : 0);

  return {
    day: (offsetDays) => new Date(today.getTime() + offsetDays * DAY_MS),
    at: (offsetDays) => new Date(now + offsetDays * DAY_MS),
    academicYear: (offsetYears = 0) => {
      const year = startYear + offsetYears;
      return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
    },
  };
}
