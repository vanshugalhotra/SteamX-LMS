/** staging:destroy-all — Destroy everything: Foundation (data), EdgeProtection, and Cert. */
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

  console.log('⚠️  This will PERMANENTLY DELETE ALL INFRASTRUCTURE:');
  console.log('  - Database, buckets, secrets, ECR, VPC (Foundation)');
  console.log('  - CloudFront WAF web ACL (EdgeProtection)');
  console.log('  - CloudFront certificate (Cert)\n');

  await promptConfirmation('destroy staging data');

  deleteLocalDevAccessKeys(config);
  run(`pnpm exec cdk destroy ${prefix}Foundation --exclusively --force`);
  deleteMediaSigningPrivateKeySecret(config);
  run(`pnpm exec cdk destroy ${prefix}EdgeProtection --exclusively --force`);
  run(`pnpm exec cdk destroy ${prefix}Cert --exclusively --force`);

  console.log('\n✓ All stacks destroyed.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
