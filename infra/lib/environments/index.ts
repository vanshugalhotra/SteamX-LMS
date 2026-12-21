/** Environment selection and validation. Adding production = one config file plus one entry in ENVIRONMENTS. */
import { recordNameInZone } from '../naming.js';
import { stagingConfig } from './staging.js';
import type { EnvConfig } from './types.js';

/** Every deployable environment, keyed by envName. CDK picks one with `-c env=<name>`. */
export const ENVIRONMENTS: Readonly<Record<string, EnvConfig>> = {
  staging: stagingConfig,
};

/** Used when no `-c env` is given, so a production deploy always has to name itself. */
export const DEFAULT_ENV = 'staging';

export interface LoadedEnvironment {
  config: EnvConfig;
  /** Receive both alarm and budget emails. */
  alertEmails: string[];
}

// Loose on purpose: catches typos such as a missing @ or a stray space, not every invalid address.
const EMAIL_PATTERN = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function loadEnvironmentConfig(
  environments: Readonly<Record<string, EnvConfig>>,
  context: { env?: unknown; region?: unknown },
  environment: NodeJS.ProcessEnv,
): LoadedEnvironment {
  const envName = context.env === undefined ? DEFAULT_ENV : String(context.env);
  const config = environments[envName];
  if (!config || config.envName !== envName) {
    throw new Error(
      `Unknown environment "${envName}"; defined: ${Object.keys(environments).join(', ')}.`,
    );
  }

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(config.githubRepo)) {
    throw new Error('githubRepo must be in owner/repo format.');
  }

  if (config.protectData && !config.dbFinalSnapshotOnDelete) {
    throw new Error('dbFinalSnapshotOnDelete must be true when protectData is true.');
  }

  // Fails synth early when appOrigin is outside the hosted zone, instead of a broken DNS record.
  recordNameInZone(new URL(config.appOrigin).hostname, config.domainName);

  const alertEmails = parseAlertEmails(environment.STEAMX_ALERT_EMAILS);

  const contextRegion = context.region === undefined ? undefined : String(context.region).trim();

  return {
    config: {
      ...config,
      region: contextRegion || environment.AWS_REGION || config.region,
    },
    alertEmails,
  };
}

/** STEAMX_ALERT_EMAILS is a comma-separated list; each address gets its own SNS email subscription. */
function parseAlertEmails(value: string | undefined): string[] {
  const emails = (value ?? '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);
  if (emails.length === 0) {
    throw new Error('STEAMX_ALERT_EMAILS is required for alarm and budget emails.');
  }
  const invalid = emails.filter((email) => !EMAIL_PATTERN.test(email));
  if (invalid.length > 0) {
    throw new Error(`STEAMX_ALERT_EMAILS has an invalid address: ${invalid.join(', ')}.`);
  }
  return [...new Set(emails)];
}
