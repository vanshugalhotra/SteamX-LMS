/**
 * Production: 2-30 schools, one AWS account of its own, single-AZ on purpose.
 * Recovery from an AZ or instance failure is a restore from backup (docs/operations/runbooks/backup-restore.md).
 */
import type { EnvConfig } from './types.js';

const DOMAIN_NAME = 'thesteamx.com';

export const productionConfig: EnvConfig = {
  envName: 'production',
  // Placeholder until the production account exists; synth refuses an empty account.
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
    maxTasks: 3,
    cpuTargetPercent: 60,
  },
  edge: {
    // Same as staging: already sized for 30 schools that each share one NAT IP (rate-limiting-strategy.md).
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
    // t4g.small allows about 190 connections; mid-deploy peak is 6 tasks x DB_POOL_MAX 10.
    dbConnections: 150,
  },
  // micro (1 GB) is too tight for PostgreSQL under real load; small (2 GB) leaves room for 30 schools.
  dbInstanceType: 't4g.small',
  dbMultiAz: false,
  // INFRA-16: two weeks of point-in-time recovery.
  dbBackupRetentionDays: 14,
  // 19:00 UTC is 00:30 IST.
  dbBackupWindowUtc: '19:00-19:30',
  dbFinalSnapshotOnDelete: true,
  dbMaxAllocatedStorageGb: 100,
  protectData: true,
  logLevel: 'info',
  // Three months, so a problem a school reports late can still be traced.
  cloudWatchRetentionDays: 90,
};
