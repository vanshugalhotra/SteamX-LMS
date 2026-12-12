import {
  cloudFormationStatus,
  getConfig,
  getRdsStatus,
  runCapture,
  stackPrefix,
} from './helpers.js';

interface EcsServiceStatus {
  desiredCount: number;
  runningCount: number;
  pendingCount: number;
  taskDefinition?: string;
}

function ecsStatus(config: ReturnType<typeof getConfig>): EcsServiceStatus | null {
  const result = runCapture(
    `aws ecs describe-services --cluster steamx-${config.envName} --services api --region ${config.region} --query "services[0]" --output json`,
  );
  const parsed = JSON.parse(result) as {
    desiredCount?: number;
    runningCount?: number;
    pendingCount?: number;
    taskDefinition?: string;
  } | null;
  if (!parsed || parsed.desiredCount === undefined) {
    return null;
  }
  return {
    desiredCount: parsed.desiredCount,
    runningCount: parsed.runningCount ?? 0,
    pendingCount: parsed.pendingCount ?? 0,
    taskDefinition: parsed.taskDefinition,
  };
}

function deployedImageTag(
  config: ReturnType<typeof getConfig>,
  taskDefinition: string | undefined,
): string {
  if (!taskDefinition) {
    return 'unknown';
  }
  const task = JSON.parse(
    runCapture(
      `aws ecs describe-task-definition --task-definition ${taskDefinition} --region ${config.region} --query "taskDefinition" --output json`,
    ),
  ) as {
    containerDefinitions?: Array<{ name?: string; image?: string }>;
  };
  const apiContainer = task.containerDefinitions?.find((container) => container.name === 'api');
  const image = apiContainer?.image;
  if (!image) {
    return 'unknown';
  }
  const separator = image.lastIndexOf(':');
  return separator >= 0 ? image.slice(separator + 1) : 'unknown';
}

async function main(): Promise<void> {
  const config = getConfig();
  const prefix = stackPrefix(config);

  const certStatus = cloudFormationStatus(config, `${prefix}Cert`);
  const foundationStatus = cloudFormationStatus(config, `${prefix}Foundation`);
  const edgeStatus = cloudFormationStatus(config, `${prefix}EdgeProtection`);
  const appStatus = cloudFormationStatus(config, `${prefix}App`);
  const ecs = ecsStatus(config);
  const rdsStatus = getRdsStatus(config);
  const imageTag = deployedImageTag(config, ecs?.taskDefinition);

  console.log(`Cert: ${certStatus}`);
  console.log(`Foundation: ${foundationStatus}`);
  console.log(`EdgeProtection: ${edgeStatus}`);
  console.log(`App: ${appStatus}`);
  console.log(
    `ECS desired/running/pending: ${ecs?.desiredCount ?? 'unknown'}/${ecs?.runningCount ?? 'unknown'}/${ecs?.pendingCount ?? 'unknown'}`,
  );
  console.log(`RDS: ${rdsStatus}`);
  console.log(`Deployed image tag: ${imageTag}`);

  let derived: 'RUNNING' | 'STOPPED' | 'APP_DESTROYED' | 'NOT_DEPLOYED';
  if (appStatus === 'absent') {
    derived = foundationStatus === 'absent' ? 'NOT_DEPLOYED' : 'APP_DESTROYED';
  } else if (ecs?.desiredCount === 0 && (rdsStatus === 'stopped' || rdsStatus === 'stopping')) {
    derived = 'STOPPED';
  } else {
    derived = 'RUNNING';
  }
  console.log(`State: ${derived}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
