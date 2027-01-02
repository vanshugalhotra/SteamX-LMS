/** Reads and writes the maintenance flag in the CloudFront KeyValueStore. */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import type { EnvConfig } from '../lib/environments/types.js';
import {
  MAINTENANCE_KEY,
  MAINTENANCE_STORE_OUTPUT,
  type MaintenanceState,
} from '../lib/maintenance.js';
import { foundationStackName } from '../lib/naming.js';

/** Runs the AWS CLI without echoing the command, because its arguments can hold the bypass token. */
function aws(config: EnvConfig, args: string[]): string {
  try {
    return execFileSync('aws', [...args, '--region', config.region], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (error: unknown) {
    const { stderr } = error as { stderr?: string };
    throw new Error(
      `aws ${args[0]} ${args[1]} failed: ${stderr?.trim() || 'is the AWS CLI installed?'}`,
    );
  }
}

/** Undefined when Foundation was last deployed before maintenance mode existed. */
export function findMaintenanceStore(config: EnvConfig): string | undefined {
  const arn = aws(config, [
    'cloudformation',
    'describe-stacks',
    '--stack-name',
    foundationStackName(config.envName),
    '--query',
    `Stacks[0].Outputs[?OutputKey=='${MAINTENANCE_STORE_OUTPUT}'].OutputValue | [0]`,
    '--output',
    'text',
  ]);
  return arn === '' || arn === 'None' ? undefined : arn;
}

/** The current flag, or null when maintenance is off. */
export function readMaintenance(config: EnvConfig, storeArn: string): MaintenanceState | null {
  // Listing returns an empty result when the flag is missing; get-key would fail like a real error.
  const value = aws(config, [
    'cloudfront-keyvaluestore',
    'list-keys',
    '--kvs-arn',
    storeArn,
    '--query',
    `Items[?Key=='${MAINTENANCE_KEY}'].Value | [0]`,
    '--output',
    'json',
  ]);
  const stored = value === '' ? null : (JSON.parse(value) as string | null);
  return stored === null ? null : (JSON.parse(stored) as MaintenanceState);
}

/** Turns maintenance on, or changes the end time. An existing bypass link keeps working. */
export function turnMaintenanceOn(
  config: EnvConfig,
  storeArn: string,
  endsAt: number | null,
): MaintenanceState {
  const bypassToken =
    readMaintenance(config, storeArn)?.bypassToken ?? randomBytes(24).toString('base64url');
  const state: MaintenanceState = { endsAt, bypassToken };
  aws(config, [
    'cloudfront-keyvaluestore',
    'put-key',
    '--kvs-arn',
    storeArn,
    '--key',
    MAINTENANCE_KEY,
    '--value',
    JSON.stringify(state),
    '--if-match',
    storeEtag(config, storeArn),
  ]);
  return state;
}

export function turnMaintenanceOff(config: EnvConfig, storeArn: string): void {
  aws(config, [
    'cloudfront-keyvaluestore',
    'delete-key',
    '--kvs-arn',
    storeArn,
    '--key',
    MAINTENANCE_KEY,
    '--if-match',
    storeEtag(config, storeArn),
  ]);
}

function storeEtag(config: EnvConfig, storeArn: string): string {
  return aws(config, [
    'cloudfront-keyvaluestore',
    'describe-key-value-store',
    '--kvs-arn',
    storeArn,
    '--query',
    'ETag',
    '--output',
    'text',
  ]);
}
