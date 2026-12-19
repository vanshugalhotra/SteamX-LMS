import type { EnvConfig } from './types.js';

export interface LoadedEnvironment {
  config: EnvConfig;
  budgetEmail: string;
  alertEmails: string[];
}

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

  const budgetEmail = environment.STEAMX_BUDGET_EMAIL?.trim();
  if (!budgetEmail) {
    throw new Error('STEAMX_BUDGET_EMAIL is required to synthesize the Foundation stack.');
  }

  const alertEmails = parseAlertEmails(environment.STEAMX_ALERT_EMAILS);

  const contextRegion = context.region === undefined ? undefined : String(context.region).trim();

  return {
    config: {
      ...config,
      region: contextRegion || environment.AWS_REGION || config.region,
    },
    budgetEmail,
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
    throw new Error('STEAMX_ALERT_EMAILS is required to synthesize the alarm topic.');
  }
  const invalid = emails.filter((email) => !EMAIL_PATTERN.test(email));
  if (invalid.length > 0) {
    throw new Error(`STEAMX_ALERT_EMAILS has an invalid address: ${invalid.join(', ')}.`);
  }
  return [...new Set(emails)];
}
