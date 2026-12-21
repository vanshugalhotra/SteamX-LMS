/** infra:create-admin --<env> [--reset] — Run the admin-create script as a one-off ECS Fargate task. */
import { execFileSync } from 'node:child_process';
import { loadEnvFile } from '../lib/load-env.js';
import { ecsClusterName } from '../lib/naming.js';
import { confirmAction, run, runCapture, selectEnvironment } from './helpers.js';

async function main(): Promise<void> {
  const { config, args } = selectEnvironment({ allowProtected: true });

  const reset = args.length === 1 && args[0] === '--reset';
  if (args.length > 0 && !reset) {
    throw new Error('Usage: pnpm infra:create-admin --<env> [--reset]');
  }
  await confirmAction(config, reset ? 'Reset the admin password' : 'Create the admin account', [
    reset
      ? 'Replaces the admin password with ADMIN_PASSWORD from apps/backend/.env.'
      : 'Creates the admin from ADMIN_STEAMX_ID and ADMIN_PASSWORD in apps/backend/.env.',
  ]);

  const existingEnvironmentKeys = new Set(Object.keys(process.env));
  let steamxId: string | undefined;
  let password: string | undefined;
  let name: string | undefined;
  try {
    loadEnvFile(new URL('../../apps/backend/.env', import.meta.url));
    steamxId = process.env.ADMIN_STEAMX_ID;
    password = process.env.ADMIN_PASSWORD;
    name = process.env.ADMIN_NAME;
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!existingEnvironmentKeys.has(key)) {
        delete process.env[key];
      }
    }
  }

  if (!steamxId || !password) {
    throw new Error('Set ADMIN_STEAMX_ID and ADMIN_PASSWORD in apps/backend/.env.');
  }

  const cluster = ecsClusterName(config.envName);

  console.log(`\nRunning admin-create as a one-off ECS task in cluster ${cluster}...`);

  // Get the service's task definition and network config
  const serviceJson = runCapture(
    `aws ecs describe-services --cluster ${cluster} --services api --region ${config.region} --query "services[0]" --output json`,
  );
  const service = JSON.parse(serviceJson) as {
    taskDefinition: string;
    networkConfiguration: {
      awsvpcConfiguration: {
        subnets: string[];
        securityGroups: string[];
        assignPublicIp: string;
      };
    };
  };

  const network = service.networkConfiguration.awsvpcConfiguration;
  const networkConfiguration = `awsvpcConfiguration={subnets=[${network.subnets.join(',')}],securityGroups=[${network.securityGroups.join(',')}],assignPublicIp=${network.assignPublicIp}}`;

  const envOverrides: Array<{ name: string; value: string }> = [
    { name: 'ADMIN_STEAMX_ID', value: steamxId },
    { name: 'ADMIN_PASSWORD', value: password },
  ];
  if (name) {
    envOverrides.push({ name: 'ADMIN_NAME', value: name });
  }

  const overrides = JSON.stringify({
    containerOverrides: [
      {
        name: 'api',
        command: ['node', 'dist/scripts/admin-create.js', ...(reset ? ['--reset'] : [])],
        environment: envOverrides,
      },
    ],
  });

  let taskResult: string;
  try {
    taskResult = execFileSync(
      'aws',
      [
        'ecs',
        'run-task',
        '--cluster',
        cluster,
        '--task-definition',
        service.taskDefinition,
        '--launch-type',
        'FARGATE',
        '--network-configuration',
        networkConfiguration,
        '--overrides',
        overrides,
        '--region',
        config.region,
        '--output',
        'json',
      ],
      { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
  } catch (error: unknown) {
    const status =
      typeof error === 'object' && error !== null && 'status' in error
        ? ` (exit code ${String(error.status)})`
        : '';
    throw new Error(
      `AWS ECS run-task failed${status}. Error details were withheld to protect admin credentials.`,
    );
  }

  const parsed = JSON.parse(taskResult) as {
    failures?: unknown[];
    tasks?: Array<{ taskArn: string }>;
  };
  if (parsed.failures?.length || !parsed.tasks?.length) {
    throw new Error(`Failed to start task: ${JSON.stringify(parsed.failures)}`);
  }

  const taskArn = parsed.tasks[0]!.taskArn;
  console.log(`Task started: ${taskArn}`);
  console.log('Waiting for task to complete...');

  run(
    `aws ecs wait tasks-stopped --cluster ${cluster} --tasks ${taskArn} --region ${config.region}`,
  );

  const exitCode = runCapture(
    `aws ecs describe-tasks --cluster ${cluster} --tasks ${taskArn} --region ${config.region} --query "tasks[0].containers[?name=='api']|[0].exitCode" --output text`,
  );

  if (exitCode !== '0') {
    throw new Error(
      `Admin-create task failed with exit code ${exitCode}. Check CloudWatch logs for details.`,
    );
  }

  console.log(
    reset ? '✓ Admin password reset successfully.' : '✓ Admin account created successfully.',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
