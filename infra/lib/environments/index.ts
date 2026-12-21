/** Environment selection and validation. Adding an environment = one config file plus one entry in ENVIRONMENTS. */
import { recordNameInZone } from '../naming.js';
import { productionConfig } from './production.js';
import { stagingConfig } from './staging.js';
import type { EnvConfig } from './types.js';

/** Every deployable environment, keyed by envName. CDK picks one with `-c env=<name>`. */
export const ENVIRONMENTS: Readonly<Record<string, EnvConfig>> = {
  staging: stagingConfig,
  production: productionConfig,
};

export interface LoadedEnvironment {
  config: EnvConfig;
  /** Receive both alarm and budget emails. */
  alertEmails: string[];
}

// Loose on purpose: catches typos such as a missing @ or a stray space, not every invalid address.
const EMAIL_PATTERN = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function loadEnvironmentConfig(
  environments: Readonly<Record<string, EnvConfig>>,
  context: { env?: unknown },
  environment: NodeJS.ProcessEnv,
): LoadedEnvironment {
  const defined = Object.keys(environments).join(', ');
  // No default: a synth, diff or deploy always names its environment, so nothing lands on one by accident.
  if (context.env === undefined) {
    throw new Error(
      `Name the environment: pnpm infra:synth --<env>, or cdk ... -c env=<name>; defined: ${defined}.`,
    );
  }
  const envName = String(context.env);
  const config = environments[envName];
  if (!config || config.envName !== envName) {
    throw new Error(`Unknown environment "${envName}"; defined: ${defined}.`);
  }

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(config.githubRepo)) {
    throw new Error('githubRepo must be in owner/repo format.');
  }

  // Catches an unfilled placeholder before CDK fails later with a lookup or CloudFront error.
  if (!/^\d{12}$/.test(config.account)) {
    throw new Error(`account for ${envName} must be a 12-digit AWS account id.`);
  }
  if (!config.mediaSigningPublicKeyPem.trim().startsWith('-----BEGIN PUBLIC KEY-----')) {
    throw new Error(`mediaSigningPublicKeyPem for ${envName} must be a PEM public key.`);
  }

  if (config.protectData && !config.dbFinalSnapshotOnDelete) {
    throw new Error('dbFinalSnapshotOnDelete must be true when protectData is true.');
  }

  // Fails synth early when appOrigin is outside the hosted zone, instead of a broken DNS record.
  recordNameInZone(new URL(config.appOrigin).hostname, config.domainName);

  const alertEmails = parseAlertEmails(environment.STEAMX_ALERT_EMAILS);

  // Region is part of the environment: never taken from the shell or .env, so CDK and the scripts agree.
  return { config, alertEmails };
}

/**
 * Picks the environment named by exactly one `--<envName>` flag (lifecycle scripts) and returns the other args.
 * Data-destroying commands pass allowProtected=false so they never run where protectData is true.
 * @throws Error when there is no flag, more than one, or a protected environment is not allowed.
 */
export function parseEnvironmentFlag(
  environments: Readonly<Record<string, EnvConfig>>,
  argv: string[],
  allowProtected: boolean,
): { config: EnvConfig; args: string[] } {
  const isEnvironmentFlag = (arg: string) =>
    arg.startsWith('--') && Object.hasOwn(environments, arg.slice(2));
  const allowedFlags = Object.values(environments)
    .filter((config) => allowProtected || !config.protectData)
    .map((config) => `--${config.envName}`)
    .join(', ');

  const flags = argv.filter(isEnvironmentFlag);
  if (flags.length !== 1) {
    throw new Error(`Pass exactly one environment flag: ${allowedFlags}.`);
  }
  const config = environments[flags[0]!.slice(2)]!;
  if (config.protectData && !allowProtected) {
    throw new Error(
      `Not allowed on ${config.envName}: its data is protected. Allowed: ${allowedFlags}.`,
    );
  }
  return { config, args: argv.filter((arg) => !isEnvironmentFlag(arg)) };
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
