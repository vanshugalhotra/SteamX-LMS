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
  dbInstanceType: string;
  dbBackupRetentionDays: number;
  dbMaxAllocatedStorageGb: number;
  protectData: boolean;
}
