export function stackPrefix(envName: string): string {
  return `Steamx${envName[0]!.toUpperCase()}${envName.slice(1)}`;
}

export function appStackName(envName: string): string {
  return `${stackPrefix(envName)}App`;
}

export function foundationStackName(envName: string): string {
  return `${stackPrefix(envName)}Foundation`;
}

export function ecsClusterName(envName: string): string {
  return `steamx-${envName}`;
}

export function ecrRepositoryName(envName: string): string {
  return `steamx-${envName}-api`;
}

export function localDevUserName(envName: string): string {
  return `steamx-${envName}-local-dev`;
}

/** Not env-scoped: each environment lives in its own AWS account. */
export const DB_INSTANCE_IDENTIFIER = 'steamx';

export function alarmName(envName: string, alarm: string): string {
  return `steamx-${envName}-${alarm}`;
}

/** Disabled by the stop script so a planned scale-to-zero does not page anyone. */
export const API_NOT_RUNNING_ALARM = 'api-not-running';

export function apiLogGroupName(envName: string): string {
  return `/steamx/${envName}/api`;
}

/** Subdomain of the ALB origin that CloudFront calls; each environment has its own hosted zone. */
const ORIGIN_SUBDOMAIN = 'origin';

export const ORIGIN_RECORD_NAME = ORIGIN_SUBDOMAIN;

export function originHostname(domainName: string): string {
  return `${ORIGIN_SUBDOMAIN}.${domainName}`;
}

/**
 * Route 53 record name of `hostname` inside the `domainName` zone; undefined for the zone apex.
 * @throws Error when the hostname is not in the zone.
 */
export function recordNameInZone(hostname: string, domainName: string): string | undefined {
  if (hostname === domainName) return undefined;
  const suffix = `.${domainName}`;
  if (!hostname.endsWith(suffix)) {
    throw new Error(`appOrigin host "${hostname}" is not inside the hosted zone "${domainName}".`);
  }
  return hostname.slice(0, -suffix.length);
}
