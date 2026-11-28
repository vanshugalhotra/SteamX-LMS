import type { EnvConfig } from './types.js';

const DOMAIN_NAME = 'version26.in';
const LOCAL_DEV_CORS_ORIGINS = ['http://localhost:3000', 'http://localhost:5173'];

export const stagingConfig: EnvConfig = {
  envName: 'staging',
  account: '761774876116',
  region: 'ap-south-1',
  githubRepo: 'vanshugalhotra/SteamX-LMS',
  githubOidcProviderArn:
    'arn:aws:iam::761774876116:oidc-provider/token.actions.githubusercontent.com',
  monthlyBudgetUsd: 25,
  domainName: DOMAIN_NAME,
  appOrigin: `https://learn.${DOMAIN_NAME}`,
  localDevCorsOrigins: LOCAL_DEV_CORS_ORIGINS,
  apiScaling: {
    minTasks: 1,
    maxTasks: 2,
    cpuTargetPercent: 60,
  },
  dbInstanceType: 't4g.micro',
  dbBackupRetentionDays: 1,
  dbMaxAllocatedStorageGb: 25,
  protectData: false,
};
