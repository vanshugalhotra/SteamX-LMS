/**
 * Deletes audit entries older than 2 years, run by hand. The age is fixed here and in a database
 * trigger, so no argument or mistake can delete newer entries.
 */
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AuditService } from '../audit/audit.service.js';
import { scrubErrorText } from '../logging/serialize-error.js';

async function main(): Promise<void> {
  const { AppModule } = await import('../app.module.js');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const deleted = await app.get(AuditService).deleteExpired();
    process.stdout.write(`Deleted ${deleted} audit entries older than 2 years.\n`);
  } finally {
    await app.close();
  }
}

try {
  await main();
} catch (error) {
  const reason = error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error';
  process.stderr.write(`Audit cleanup failed. ${scrubErrorText(reason)}\n`);
  process.exitCode = 1;
}
