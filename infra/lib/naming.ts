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
