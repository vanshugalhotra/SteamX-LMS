import type { EnvConfig } from './types.js';

export interface LoadedEnvironment {
  config: EnvConfig;
  /** Receive both alarm and budget emails. */
  alertEmails: string[];
}

// AWS Budgets accepts at most 10 email subscribers per notification.
const MAX_ALERT_EMAILS = 10;
// Loose on purpose: catches typos such as a missing @ or a stray space, not every invalid address.
const EMAIL_PATTERN = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function loadEnvironmentConfig(
  config: EnvConfig,
  context: { env?: unknown; region?: unknown },
  environment: NodeJS.ProcessEnv,
): LoadedEnvironment {
  const envName = context.env === undefined ? config.envName : String(context.env);
  if (envName !== config.envName) {
    throw new Error(`Unknown environment "${envName}"; only ${config.envName} is defined.`);
  }

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(config.githubRepo)) {
    throw new Error('githubRepo must be in owner/repo format.');
  }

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

/**
 * STEAMX_ALERT_EMAILS is a comma-separated list. Each address gets an SNS subscription for alarms
 * and is a subscriber on every budget notification.
 */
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
  const unique = [...new Set(emails)];
  if (unique.length > MAX_ALERT_EMAILS) {
    throw new Error(`STEAMX_ALERT_EMAILS allows at most ${MAX_ALERT_EMAILS} addresses.`);
  }
  return unique;
}
