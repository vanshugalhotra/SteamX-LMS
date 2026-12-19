export interface EnvConfig {
  envName: string;
  account: string;
  region: string;
  githubRepo: string;
  githubOwnerId: string;
  githubRepositoryId: string;
  monthlyBudgetUsd: number;
  domainName: string;
  appOrigin: string;
  mediaSigningPublicKeyPem: string;
  mediaSigningPrivateKeySecretName: string;
  apiScaling: {
    minTasks: number;
    maxTasks: number;
    cpuTargetPercent: number;
  };
  edge: {
    rateLimitsPer5Min: {
      login: number;
      api: number;
      all: number | null;
    };
  };
  /** Alarm thresholds. Start low and tune after a week of real data (docs/operations/runbooks/alarms.md). */
  alarms: {
    api5xxPer5Min: number;
    appErrorLinesPer5Min: number;
    dbCpuPercent: number;
    dbFreeStorageGb: number;
    dbConnections: number;
  };
  dbInstanceType: string;
  dbBackupRetentionDays: number;
  dbMaxAllocatedStorageGb: number;
  protectData: boolean;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  cloudWatchRetentionDays: 30 | 90;
}
