/** infra:stop --<env> — Show the maintenance page, scale the API to zero, mute the api-not-running alarm and stop RDS. */
import { API_NOT_RUNNING_ALARM, alarmName, ecsClusterName } from '../lib/naming.js';
import { confirmAction, run, selectEnvironment, stopRds } from './helpers.js';
import { findMaintenanceStore, readMaintenance, turnMaintenanceOn } from './maintenance-flag.js';

async function main(): Promise<void> {
  const { config } = selectEnvironment({ allowProtected: true });
  await confirmAction(config, 'Stop the environment', [
    'Scales the API to 0 tasks: the site is down for every school until infra:start.',
    'Shows the maintenance page until you run infra:maintenance off.',
    'Mutes the api-not-running alarm, so nobody is paged while it is down.',
    'Stops the database. AWS starts it again by itself after 7 days.',
  ]);

  // First, so users see the page instead of errors while the API goes down.
  const storeArn = findMaintenanceStore(config);
  if (!storeArn) {
    console.log('Maintenance mode is not deployed yet; users will see load errors instead.');
  } else if (!readMaintenance(config, storeArn)) {
    console.log('Turning maintenance on...');
    turnMaintenanceOn(config, storeArn, null);
  }

  const cluster = ecsClusterName(config.envName);

  const resourceId = `service/${cluster}/api`;
  console.log('Setting autoscaling min/max to 0...');
  run(
    `aws application-autoscaling register-scalable-target --service-namespace ecs --scalable-dimension ecs:service:DesiredCount --resource-id ${resourceId} --min-capacity 0 --max-capacity 0 --region ${config.region}`,
  );

  console.log('Setting ECS desired count to 0...');
  run(
    `aws ecs update-service --cluster ${cluster} --service api --desired-count 0 --region ${config.region} --no-cli-pager`,
  );

  console.log('Muting the api-not-running alarm until infra:start...');
  run(
    `aws cloudwatch disable-alarm-actions --alarm-names ${alarmName(config.envName, API_NOT_RUNNING_ALARM)} --region ${config.region}`,
  );

  stopRds(config);

  console.log('\n✓ Environment stopped. Ongoing costs: RDS stopped storage, S3, CloudFront.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
