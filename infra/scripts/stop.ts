/** staging:stop — Scale to zero and stop RDS. */
import { API_NOT_RUNNING_ALARM, alarmName, ecsClusterName } from '../lib/naming.js';
import { getConfig, run, stopRds } from './helpers.js';

async function main(): Promise<void> {
  const config = getConfig();

  console.log('This will:');
  console.log('  1. Set ECS autoscaling min/max to 0 and desired count to 0');
  console.log('  2. Mute the api-not-running alarm (a planned stop is not an outage)');
  console.log('  3. Stop the RDS instance');
  console.log(`  Region: ${config.region}, Cluster: ${ecsClusterName(config.envName)}\n`);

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

  console.log('Muting the api-not-running alarm until the start script runs...');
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
