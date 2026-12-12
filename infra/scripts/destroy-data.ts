/** staging:destroy-data — Destroy the Foundation stack (deletes database, buckets, secrets). */
import {
  appStackExists,
  deleteLocalDevAccessKeys,
  deleteMediaSigningPrivateKeySecret,
  getConfig,
  promptConfirmation,
  run,
  stackPrefix,
} from './helpers.js';

async function main(): Promise<void> {
  const config = getConfig();

  if (config.protectData) {
    throw new Error('Cannot destroy data: protectData is true for this environment.');
  }

  const prefix = stackPrefix(config);
  if (appStackExists(config)) {
    throw new Error(
      `The ${prefix}App stack still exists. Run staging:destroy first to remove the App stack.`,
    );
  }

  console.log('⚠️  This will PERMANENTLY DELETE:');
  console.log('  - The RDS database and all data');
  console.log('  - S3 buckets (media and uploads) and all objects');
  console.log('  - ECR repository and all images');
  console.log('  - Secrets Manager secrets');
  console.log('  - VPC and all networking resources\n');

  await promptConfirmation('destroy staging data');

  deleteLocalDevAccessKeys(config);
  run(`pnpm exec cdk destroy ${prefix}Foundation --exclusively --force`);
  deleteMediaSigningPrivateKeySecret(config);

  console.log(
    '\n✓ Foundation stack and its external media signing secret destroyed. Cert and EdgeProtection remain.',
  );
}

export { main as destroyData };

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
