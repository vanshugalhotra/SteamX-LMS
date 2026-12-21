import type { EnvConfig } from './types.js';

const DOMAIN_NAME = 'thesteamx.com';

export const productionConfig: EnvConfig = {
  envName: 'production',
  // Fill in once the production account exists.
  account: '',
  region: 'ap-south-1',
  githubRepo: 'vanshugalhotra/SteamX-LMS',
  githubOwnerId: '48551590',
  githubRepositoryId: '1402998217',
  // An alert threshold, not a cap. Steady state is roughly $110 (RDS t4g.small, 1 task, ALB, WAF, IPv4).
  monthlyBudgetUsd: 150,
  domainName: DOMAIN_NAME,
  appOrigin: `https://learn.${DOMAIN_NAME}`,
  // Placeholder: generate the key pair in the production account (runbooks/cloudfront-media-signing-key.md).
  mediaSigningPublicKeyPem: '',
  mediaSigningPrivateKeySecretName: 'steamx-production-cloudfront-media-signing-private-key',
  apiScaling: {
    // One task is enough at this scale; a crashed task is replaced in about two minutes.
    minTasks: 1,
    maxTasks: 2,
    cpuTargetPercent: 60,
  },
  edge: {
    rateLimitsPer5Min: {
      login: 600,
      api: 10000,
      all: 30000,
    },
  },
  alarms: {
    api5xxPer5Min: 5,
    loadBalancer5xxPer5Min: 5,
    loadBalancer4xxPer5Min: 50,
    appErrorLinesPer5Min: 1,
    dbCpuPercent: 80,
    dbFreeStorageGb: 5,
    dbConnections: 150,
  },
  dbInstanceType: 't4g.small',
  dbMultiAz: false,
  dbBackupRetentionDays: 14,
  // 19:00 UTC is 00:30 IST.
  dbBackupWindowUtc: '19:00-19:30',
  dbFinalSnapshotOnDelete: true,
  dbMaxAllocatedStorageGb: 100,
  protectData: true,
  logLevel: 'info',
  cloudWatchRetentionDays: 90,
};
