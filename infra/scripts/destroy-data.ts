/** infra:destroy-data --<env> — Destroy the Foundation stack (database, buckets, secrets). Never on protected envs. */
import { destroyFoundation, selectEnvironment } from './helpers.js';

async function main(): Promise<void> {
  await destroyFoundation(selectEnvironment({ allowProtected: false }).config, [
    'The RDS database and all data',
    'S3 buckets (media and uploads) and all objects',
    'ECR repository and all images',
    'Secrets Manager secrets',
    'VPC and all networking resources',
  ]);
  console.log(
    '\n✓ Foundation stack and its external media signing secret destroyed. Cert and EdgeProtection remain.',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
