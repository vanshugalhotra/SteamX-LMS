/** staging:destroy-all — Destroy everything: Foundation (data), EdgeProtection, and Cert. */
import { destroyFoundation, getConfig, run, stackPrefix } from './helpers.js';

async function main(): Promise<void> {
  const config = getConfig();
  const prefix = stackPrefix(config);

  await destroyFoundation(config, [
    'Database, buckets, secrets, ECR, VPC (Foundation)',
    'CloudFront WAF web ACL (EdgeProtection)',
    'CloudFront certificate (Cert)',
  ]);
  run(`pnpm exec cdk destroy ${prefix}EdgeProtection --exclusively --force`);
  run(`pnpm exec cdk destroy ${prefix}Cert --exclusively --force`);

  console.log('\n✓ All stacks destroyed.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
