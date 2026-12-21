/** infra:destroy --<env> — Destroy the App stack and stop RDS. Data, buckets and images are kept. */
import { confirmAction, run, selectEnvironment, stackPrefix, stopRds } from './helpers.js';

async function main(): Promise<void> {
  const { config } = selectEnvironment({ allowProtected: true });
  const appStack = `${stackPrefix(config)}App`;

  await confirmAction(
    config,
    `Destroy ${appStack}`,
    [
      `Deletes the API service, load balancer and DNS record: the site is down until infra:deploy --${config.envName} app.`,
      'Stops the database. Data, buckets, secrets and images are kept.',
    ],
    `destroy ${config.envName} app`,
  );

  run(`pnpm exec cdk destroy ${appStack} --exclusively --force`);
  stopRds(config);

  console.log(
    '\n✓ App stack destroyed, RDS stopped. Ongoing costs: RDS stopped storage, S3, CloudFront, Foundation resources.',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
