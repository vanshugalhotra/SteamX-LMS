/** infra:start --<env> — Start RDS, restore the API's autoscaling and unmute the api-not-running alarm. */
import { API_NOT_RUNNING_ALARM, alarmName, ecsClusterName } from '../lib/naming.js';
import { confirmAction, ensureRdsAvailable, run, selectEnvironment } from './helpers.js';

async function main(): Promise<void> {
  const { config } = selectEnvironment({ allowProtected: true });
  const { minTasks, maxTasks } = config.apiScaling;
  await confirmAction(config, 'Start the environment', [
    'Starts the database if stopped (takes several minutes).',
    `Restores the API to ${minTasks}-${maxTasks} tasks and waits until it is stable.`,
    'Unmutes the api-not-running alarm once the API is up.',
  ]);

  // Start RDS
  await ensureRdsAvailable(config);

  const cluster = ecsClusterName(config.envName);
  const resourceId = `service/${cluster}/api`;

  // Restore autoscaling
  console.log(
    `Restoring autoscaling: min=${config.apiScaling.minTasks}, max=${config.apiScaling.maxTasks}...`,
  );
  run(
    `aws application-autoscaling register-scalable-target --service-namespace ecs --scalable-dimension ecs:service:DesiredCount --resource-id ${resourceId} --min-capacity ${config.apiScaling.minTasks} --max-capacity ${config.apiScaling.maxTasks} --region ${config.region}`,
  );

  // Set desired count
  console.log(`Setting desired count to ${config.apiScaling.minTasks}...`);
  run(
    `aws ecs update-service --cluster ${cluster} --service api --desired-count ${config.apiScaling.minTasks} --region ${config.region} --no-cli-pager`,
  );

  // Wait for service stable
  console.log('Waiting for service to stabilize...');
  run(`aws ecs wait services-stable --cluster ${cluster} --services api --region ${config.region}`);

  // Only after the service is stable, so the start itself does not raise the alarm.
  run(
    `aws cloudwatch enable-alarm-actions --alarm-names ${alarmName(config.envName, API_NOT_RUNNING_ALARM)} --region ${config.region}`,
  );

  console.log('\n✓ Environment started. ECS and RDS are running.');
  // Not turned off here: the operator checks the site through the bypass link first.
  console.log(
    `If maintenance is on, get your bypass link with: pnpm infra:maintenance --${config.envName} status\n` +
      `Check the site, then reopen it with: pnpm infra:maintenance --${config.envName} off`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
