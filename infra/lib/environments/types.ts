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
    /** 5xx the load balancer itself returns (502/503/504): tasks unreachable, crashing or too slow. */
    loadBalancer5xxPer5Min: number;
    /** 4xx the load balancer itself returns; near zero normally, a flood means CloudFront is refused (origin header). */
    loadBalancer4xxPer5Min: number;
    appErrorLinesPer5Min: number;
    dbCpuPercent: number;
    dbFreeStorageGb: number;
    dbConnections: number;
  };
  dbInstanceType: string;
  /** A standby in a second AZ: survives an AZ outage and patching with ~1 min failover; doubles DB cost. */
  dbMultiAz: boolean;
  /** Days of automated backups, which is also how far back point-in-time recovery reaches. */
  dbBackupRetentionDays: number;
  /** Daily 30-minute backup window in UTC (hh:mm-hh:mm); must not overlap the Sunday maintenance window. */
  dbBackupWindowUtc: string;
  /** Snapshot the database when CloudFormation deletes it. Required when protectData is true. */
  dbFinalSnapshotOnDelete: boolean;
  dbMaxAllocatedStorageGb: number;
  protectData: boolean;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  cloudWatchRetentionDays: 30 | 90;
}
