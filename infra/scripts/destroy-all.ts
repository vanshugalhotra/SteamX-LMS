/** infra:destroy-all --<env> — Destroy Foundation (data), EdgeProtection and Cert. Never on protected envs. */
import { destroyFoundation, run, selectEnvironment, stackPrefix } from './helpers.js';

async function main(): Promise<void> {
  const { config } = selectEnvironment({ allowProtected: false });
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
