import { readFile, readdir } from 'node:fs/promises';
import { Pool } from 'pg';
import { getTestDatabaseUrl } from './setup-env.js';

// Every migration that changes roles, permissions or grants must use this suffix, or tests lose its rows.
const REFERENCE_MIGRATION_SUFFIX = '_reference_data';

export async function resetTestDatabase(): Promise<void> {
  const pool = new Pool({ connectionString: getTestDatabaseUrl() });
  try {
    await pool.query(`
      DO $reset$
      DECLARE
        table_list text;
      BEGIN
        SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
        INTO table_list
        FROM pg_tables
        WHERE schemaname = 'public'
          AND tablename NOT IN (
            '_prisma_migrations',
            'roles',
            'permissions',
            'role_permissions'
          );

        IF table_list IS NOT NULL THEN
          EXECUTE 'TRUNCATE TABLE ' || table_list || ' RESTART IDENTITY CASCADE';
        END IF;
      END
      $reset$;
    `);

    const migrationsUrl = new URL('../../../prisma/migrations/', import.meta.url);
    const migrationDirectories = await readdir(migrationsUrl, { withFileTypes: true });
    // Names start with a timestamp, so sorting replays them in the order Prisma applied them.
    const referenceMigrations = migrationDirectories
      .filter((entry) => entry.isDirectory() && entry.name.endsWith(REFERENCE_MIGRATION_SUFFIX))
      .map((entry) => entry.name)
      .sort();
    if (referenceMigrations.length === 0) {
      throw new Error('No reference-data migration directory was found.');
    }

    await pool.query('DELETE FROM role_permissions');
    for (const migrationName of referenceMigrations) {
      const migrationSql = await readFile(
        new URL(`${migrationName}/migration.sql`, migrationsUrl),
        'utf8',
      );
      for (const statement of migrationSql
        .split(';')
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0)) {
        await pool.query(statement);
      }
    }
  } finally {
    await pool.end();
  }
}

await resetTestDatabase();
