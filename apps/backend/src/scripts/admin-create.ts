/** Command-line entry point for initial admin provisioning and deliberate password recovery. */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FirstAdminService } from '../auth/services/first-admin.service.js';
import { FirstAdminError, type FirstAdminInput } from '../auth/types/first-admin.js';

const ADMIN_CREATE_USAGE = 'Usage: pnpm --filter @steamx/backend admin:create [--reset]';

/** Reads the one-time setup credentials; fails early when either required value is missing. */
export function readFirstAdminInput(environment: NodeJS.ProcessEnv): FirstAdminInput {
  const steamxId = environment.ADMIN_STEAMX_ID;
  if (!steamxId) {
    throw new FirstAdminError('ADMIN_STEAMX_ID is required.');
  }

  const password = environment.ADMIN_PASSWORD;
  if (!password) {
    throw new FirstAdminError('ADMIN_PASSWORD is required.');
  }

  return {
    steamxId,
    password,
    name: environment.ADMIN_NAME,
  };
}

/** Runs setup in a Nest application context and always closes its database resources. */
export async function runAdminCreate(
  args: string[],
  environment: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const reset = args.length === 1 && args[0] === '--reset';
  if (args.length > 0 && !reset) {
    throw new FirstAdminError(ADMIN_CREATE_USAGE);
  }

  const input = readFirstAdminInput(environment);
  const { AppModule } = await import('../app.module.js');

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });

  try {
    const firstAdmin = app.get(FirstAdminService);
    if (reset) {
      const steamxId = await firstAdmin.resetAdminPassword(input);
      return `password reset for ${steamxId}`;
    }

    const result = await firstAdmin.create(input);
    if (result.created) {
      return `Created the first admin account for ${result.steamxId}.`;
    }

    return `Admin account ${result.steamxId} already exists; no account was created. To reset its password, rerun with --reset.`;
  } finally {
    await app.close();
  }
}

async function main(): Promise<void> {
  try {
    const output = await runAdminCreate(process.argv.slice(2));
    process.stdout.write(`${output}\n`);
  } catch (error: unknown) {
    if (error instanceof FirstAdminError) {
      process.stderr.write(`${error.message}\n`);
    } else {
      process.stderr.write(
        'Admin command failed. Check the database connection and run `pnpm --filter @steamx/backend migrate:deploy` if migrations are pending.\n',
      );
    }
    process.exitCode = 1;
  }
}

const entryPoint = process.argv[1];
// Keep imports from tests from invoking the CLI as a side effect.
if (
  entryPoint &&
  realpathSync(resolve(entryPoint)) === realpathSync(fileURLToPath(import.meta.url))
) {
  await main();
}
