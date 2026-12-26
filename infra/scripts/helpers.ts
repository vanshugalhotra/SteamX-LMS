/**
 * Shared helpers for the infra:* lifecycle scripts. Every script names its environment with a `--<env>` flag
 * and asks for confirmation; data-destroying scripts refuse environments with protectData.
 */
import { execSync, type ExecSyncOptionsWithBufferEncoding } from 'node:child_process';
import { createInterface } from 'node:readline';
import { loadInfraEnv } from '../lib/load-env.js';
import { ENVIRONMENTS, parseEnvironmentFlag } from '../lib/environments/index.js';
import type { EnvConfig } from '../lib/environments/types.js';
import {
  DB_INSTANCE_IDENTIFIER,
  ecsClusterName,
  localDevUserName,
  stackPrefix as getStackPrefix,
} from '../lib/naming.js';

loadInfraEnv();

/** Reads the `--<env>` flag from the command line; exits with the reason when it is missing or not allowed. */
export function selectEnvironment(options: { allowProtected: boolean }): {
  config: EnvConfig;
  args: string[];
} {
  try {
    return parseEnvironmentFlag(ENVIRONMENTS, process.argv.slice(2), options.allowProtected);
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

/**
 * Prints what the command is about to do and which AWS account the current credentials belong to (a note for
 * the operator, not a check), then waits for the phrase (the environment name by default).
 * @throws Error when the phrase does not match.
 */
export async function confirmAction(
  config: EnvConfig,
  action: string,
  consequences: string[],
  phrase = config.envName,
): Promise<void> {
  console.log(`\n⚠️  ${action}: ${config.envName} (account ${config.account}, ${config.region})`);
  for (const consequence of consequences) console.log(`  - ${consequence}`);
  console.log(`  Your AWS credentials are for account ${currentAwsAccount()}.\n`);
  await promptConfirmation(phrase);
}

function currentAwsAccount(): string {
  try {
    return runCapture('aws sts get-caller-identity --query Account --output text');
  } catch {
    return 'unknown (aws sts get-caller-identity failed)';
  }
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

/** The only way scripts call CDK: the app refuses to synthesize without `-c env`. */
export function runCdk(config: EnvConfig, args: string): void {
  run(`pnpm exec cdk ${args} -c env=${config.envName}`);
}

export function runCapture(command: string): string {
  return execSync(command, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
}

async function promptConfirmation(phrase: string): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const answer = await new Promise<string>((resolve) => {
    rl.question(`Type "${phrase}" to confirm: `, resolve);
  });
  rl.close();
  if (answer.trim() !== phrase) {
    throw new Error('Confirmation phrase did not match. Aborting.');
  }
}

/** Full SHA, because the short form's length differs between CI's shallow clone and a full clone. */
export function getGitSha(): string {
  return runCapture('git rev-parse HEAD');
}

/**
 * A protected environment gets only the code CI is releasing: HEAD must be the tip of origin/main.
 * Older commits are refused too, so a stale checkout cannot roll back what CI deployed.
 * @throws Error when HEAD differs from origin/main after a fetch.
 */
export function assertHeadIsOriginMain(): void {
  runCapture('git fetch origin main --quiet');
  if (runCapture('git rev-parse HEAD') !== runCapture('git rev-parse origin/main')) {
    throw new Error(
      'HEAD is not the tip of origin/main. Protected environments deploy only merged, current code: check out main and pull.',
    );
  }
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
      `The ${prefix}App stack still exists. Run infra:destroy --${config.envName} first to remove the App stack.`,
    );
  }

  await confirmAction(
    config,
    'PERMANENTLY DELETE (cannot be undone)',
    deletes,
    `destroy ${config.envName} data`,
  );

  deleteLocalDevAccessKeys(config);
  runCdk(config, `destroy ${prefix}Foundation --exclusively --force`);
  deleteMediaSigningPrivateKeySecret(config);
}

/** @throws Error when the working tree has uncommitted or untracked files. */
export function assertCleanWorkingTree(): void {
  if (runCapture('git status --porcelain') !== '') {
    throw new Error(
      'Uncommitted or untracked files found. Commit or stash them: a deploy must match a commit (the image is tagged with its sha).',
    );
  }
}
