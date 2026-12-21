/** Shared helpers for lifecycle scripts. These scripts manage staging only; production deploys run through GitHub Actions. */
import { execSync, type ExecSyncOptionsWithBufferEncoding } from 'node:child_process';
import { createInterface } from 'node:readline';
import { loadInfraEnv } from '../lib/load-env.js';
import { stagingConfig } from '../lib/environments/staging.js';
import type { EnvConfig } from '../lib/environments/types.js';
import {
  DB_INSTANCE_IDENTIFIER,
  ecsClusterName,
  localDevUserName,
  stackPrefix as getStackPrefix,
} from '../lib/naming.js';

loadInfraEnv();

/** @throws Error when pointed at a protected (production) environment. */
export function getConfig(): EnvConfig {
  const config = stagingConfig;
  if (config.protectData) {
    throw new Error('Local lifecycle scripts are for unprotected environments only.');
  }
  return config;
}

export function stackPrefix(config: EnvConfig): string {
  return getStackPrefix(config.envName);
}

export function deleteLocalDevAccessKeys(config: EnvConfig): void {
  const userName = localDevUserName(config.envName);
  const userCount = runCapture(
    `aws iam list-users --query "Users[?UserName=='${userName}'] | length(@)" --output text`,
  );
  if (userCount === '0') {
    console.log(`Local development user ${userName} does not exist; skipping access-key cleanup.`);
    return;
  }

  const keyIds = runCapture(
    `aws iam list-access-keys --user-name ${userName} --query "AccessKeyMetadata[].AccessKeyId" --output text`,
  )
    .split(/\s+/)
    .filter(Boolean);
  for (const keyId of keyIds) {
    console.log(`Deleting one access key for ${userName}...`);
    run(`aws iam delete-access-key --user-name ${userName} --access-key-id ${keyId}`);
  }
}

export function deleteMediaSigningPrivateKeySecret(config: EnvConfig): void {
  const secretArn = runCapture(
    `aws secretsmanager list-secrets --filters Key=name,Values=${config.mediaSigningPrivateKeySecretName} --region ${config.region} --query "SecretList[0].ARN" --output text`,
  );
  if (!secretArn || secretArn === 'None') {
    console.log('CloudFront media signing secret does not exist; skipping its deletion.');
    return;
  }
  run(
    `aws secretsmanager delete-secret --secret-id ${config.mediaSigningPrivateKeySecretName} --force-delete-without-recovery --region ${config.region}`,
  );
}

export function run(
  command: string,
  options?: ExecSyncOptionsWithBufferEncoding & { silent?: boolean },
): string {
  const { silent, ...opts } = options ?? {};
  if (!silent) {
    console.log(`$ ${command}`);
  }
  const result = execSync(command, {
    encoding: 'utf-8',
    stdio: silent ? 'pipe' : 'inherit',
    ...opts,
  });
  return typeof result === 'string' ? result : '';
}

export function runCapture(command: string): string {
  return execSync(command, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

export async function promptConfirmation(phrase: string): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const answer = await new Promise<string>((resolve) => {
    rl.question(`Type "${phrase}" to confirm: `, resolve);
  });
  rl.close();
  if (answer.trim() !== phrase) {
    throw new Error('Confirmation phrase did not match. Aborting.');
  }
}

export function getGitShortSha(): string {
  return runCapture('git rev-parse --short HEAD');
}

/** @throws Error when the instance does not exist or the CLI call fails. */
function rdsStatus(config: EnvConfig): string {
  return runCapture(
    `aws rds describe-db-instances --db-instance-identifier ${DB_INSTANCE_IDENTIFIER} --region ${config.region} --query "DBInstances[0].DBInstanceStatus" --output text`,
  );
}

export async function ensureRdsAvailable(config: EnvConfig): Promise<void> {
  let status = rdsStatus(config);

  if (status === 'available') {
    return;
  }
  if (status === 'stopping') {
    const deadline = Date.now() + 15 * 60 * 1000;
    while (status === 'stopping') {
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting 15 minutes for RDS to stop (last status: ${status}).`);
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 15_000));
      status = rdsStatus(config);
    }
  }
  if (status === 'stopped') {
    startRdsAndWait(config);
    return;
  }
  if (
    [
      'starting',
      'upgrading',
      'resetting-master-credentials',
      'rebooting',
      'modifying',
      'backing-up',
      'creating',
      'maintenance',
      'storage-optimization',
      'renaming',
      'restoring',
      'configuring-enhanced-monitoring',
    ].includes(status)
  ) {
    run(
      `aws rds wait db-instance-available --db-instance-identifier ${DB_INSTANCE_IDENTIFIER} --region ${config.region}`,
    );
    return;
  }
  throw new Error(`Unknown or failed RDS status: ${status}`);
}

export function isRdsStopped(config: EnvConfig): boolean {
  try {
    return rdsStatus(config) === 'stopped';
  } catch {
    return false;
  }
}

export function rdsExists(config: EnvConfig): boolean {
  try {
    rdsStatus(config);
    return true;
  } catch {
    return false;
  }
}

export function startRdsAndWait(config: EnvConfig): void {
  console.log('Starting RDS instance...');
  run(
    `aws rds start-db-instance --db-instance-identifier ${DB_INSTANCE_IDENTIFIER} --region ${config.region}`,
  );
  console.log('Waiting for RDS to become available (this can take several minutes)...');
  run(
    `aws rds wait db-instance-available --db-instance-identifier ${DB_INSTANCE_IDENTIFIER} --region ${config.region}`,
  );
  console.log('✓ RDS is available.');
}

export function stopRds(config: EnvConfig): void {
  if (!rdsExists(config)) {
    console.log('RDS instance does not exist; skipping stop.');
    return;
  }
  if (isRdsStopped(config)) {
    console.log('RDS is already stopped.');
    return;
  }
  console.log('Stopping RDS instance...');
  run(
    `aws rds stop-db-instance --db-instance-identifier ${DB_INSTANCE_IDENTIFIER} --region ${config.region}`,
  );
  console.log('✓ RDS stop initiated.');
}

export function ecsServiceExists(config: EnvConfig): boolean {
  try {
    const result = runCapture(
      `aws ecs describe-services --cluster ${ecsClusterName(config.envName)} --services api --region ${config.region} --query "services[?status=='ACTIVE']|length(@)" --output text`,
    );
    return result !== '0' && result !== '';
  } catch {
    return false;
  }
}

export function appStackExists(config: EnvConfig): boolean {
  const prefix = stackPrefix(config);
  try {
    const status = runCapture(
      `aws cloudformation describe-stacks --stack-name ${prefix}App --region ${config.region} --query "Stacks[0].StackStatus" --output text`,
    );
    return !status.includes('DELETE_COMPLETE');
  } catch {
    return false;
  }
}

/**
 * Deletes the Foundation stack (database, buckets, secrets, ECR, VPC) and the external signing secret.
 * Asks for confirmation first.
 * @throws Error when data is protected or the App stack still exists.
 */
export async function destroyFoundation(config: EnvConfig, deletes: string[]): Promise<void> {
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
  for (const item of deletes) console.log(`  - ${item}`);
  console.log('');
  await promptConfirmation('destroy staging data');

  deleteLocalDevAccessKeys(config);
  run(`pnpm exec cdk destroy ${prefix}Foundation --exclusively --force`);
  deleteMediaSigningPrivateKeySecret(config);
}

/** @throws Error when the working tree has uncommitted or untracked files. */
export function assertCleanWorkingTree(): void {
  if (runCapture('git status --porcelain') !== '') {
    throw new Error(
      'Uncommitted or untracked files found. Commit or stash them: the image is tagged with the HEAD sha.',
    );
  }
}
