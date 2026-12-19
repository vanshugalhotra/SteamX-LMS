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

export function alarmName(envName: string, alarm: string): string {
  return `steamx-${envName}-${alarm}`;
}

/** Disabled by staging:stop so a planned scale-to-zero does not page anyone. */
export const API_NOT_RUNNING_ALARM = 'api-not-running';

export function apiLogGroupName(envName: string): string {
  return `/steamx/${envName}/api`;
}
