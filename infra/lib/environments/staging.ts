import type { EnvConfig } from './types.js';

const DOMAIN_NAME = 'version26.in';

export const stagingConfig: EnvConfig = {
  envName: 'staging',
  account: '761774876116',
  region: 'ap-south-1',
  githubRepo: 'vanshugalhotra/SteamX-LMS',
  githubOwnerId: '48551590',
  githubRepositoryId: '1402998217',
  monthlyBudgetUsd: 25,
  domainName: DOMAIN_NAME,
  appOrigin: `https://learn.${DOMAIN_NAME}`,
  mediaSigningPublicKeyPem: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsT0KBMm0i5DlbCn6/iJG
ooQa+fcT1ZX3BP+TBX/wi39qFBs0seZOxqe3UQu5yNWk1vg5R5zd5aa6ct+DWlsR
EFvCOOI5c5/OhiVatft4DsrGdr/kB4aYUmbrCMdOYEd7C9CiGzRlIg35Hkq57JeZ
PpFiE00aiUH82QNfKTm+eE0iySXXtYTMP+yAs8zntmW+rCfDbsFJlZ9wG5j7hKio
8xX3tLtCc1NHFaxY46RFr8Wthd6XzNc1PP+F4gynVMi95q1kR3FR71qxC6v4IVIS
goR5SOXcAK7IzpQ3udoKM3vt5CD/9GN1IkMtpjYiIM9UERFoBq5o9FKnXiuai6YO
aQIDAQAB
-----END PUBLIC KEY-----`,
  mediaSigningPrivateKeySecretName: 'steamx-staging-cloudfront-media-signing-private-key',
  apiScaling: {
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
    // App 4xx count as target 4xx, not here. Clients closing early (460) add a little noise.
    loadBalancer4xxPer5Min: 50,
    // Every error line means "a human should look" (logging.md), so one is enough.
    appErrorLinesPer5Min: 1,
    dbCpuPercent: 80,
    // RDS storage autoscaling stops at dbMaxAllocatedStorageGb; past that only a human can help.
    dbFreeStorageGb: 2,
    // t4g.micro allows about 80 connections; the app uses up to 4 tasks x DB_POOL_MAX 10 mid-deploy.
    dbConnections: 60,
  },
  dbInstanceType: 't4g.micro',
  dbMultiAz: false,
  dbBackupRetentionDays: 1,
  // 19:00 UTC is 00:30 IST.
  dbBackupWindowUtc: '19:00-19:30',
  dbFinalSnapshotOnDelete: false,
  // At least 26% above the 20 GiB allocated, or RDS keeps sending "approaching the maximum" events.
  dbMaxAllocatedStorageGb: 30,
  protectData: false,
  logLevel: 'info',
  cloudWatchRetentionDays: 30,
};
