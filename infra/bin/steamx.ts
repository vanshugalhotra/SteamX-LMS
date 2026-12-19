#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { loadEnvironmentConfig } from '../lib/environments/index.js';
import { stagingConfig } from '../lib/environments/staging.js';
import { loadInfraEnv } from '../lib/load-env.js';
import { AppStack } from '../lib/app-stack.js';
import { FoundationStack } from '../lib/foundation-stack.js';
import { EdgeCertificateStack } from '../lib/edge-certificate-stack.js';
import { EdgeProtectionStack } from '../lib/edge-protection-stack.js';
import { parseLocalDevContext } from '../lib/local-dev.js';
import { stackPrefix } from '../lib/naming.js';

loadInfraEnv();

const app = new App();
const environment = loadEnvironmentConfig(
  stagingConfig,
  {
    env: app.node.tryGetContext('env'),
    region: app.node.tryGetContext('region'),
  },
  process.env,
);
const config = environment.config;
const prefix = stackPrefix(config.envName);
const localDev = parseLocalDevContext(app.node.tryGetContext('localDev'));

const certStack = new EdgeCertificateStack(app, `${prefix}Cert`, config, {
  stackName: `${prefix}Cert`,
  env: { account: config.account, region: 'us-east-1' },
  crossRegionReferences: true,
});

const edgeProtectionStack = new EdgeProtectionStack(app, `${prefix}EdgeProtection`, config, {
  stackName: `${prefix}EdgeProtection`,
  env: { account: config.account, region: 'us-east-1' },
  crossRegionReferences: true,
});

const foundationStack = new FoundationStack(
  app,
  `${prefix}Foundation`,
  config,
  environment.budgetEmail,
  {
    stackName: `${prefix}Foundation`,
    env: { account: config.account, region: config.region },
    edgeCertificate: certStack.certificate,
    edgeWebAclArn: edgeProtectionStack.webAclArn,
    localDev,
    alertEmails: environment.alertEmails,
    crossRegionReferences: true,
  },
);
foundationStack.addStackDependency(certStack);
foundationStack.addStackDependency(edgeProtectionStack);

const appStack = new AppStack(app, `${prefix}App`, config, {
  vpc: foundationStack.network.vpc,
  ecsSg: foundationStack.network.ecsSg,
  albSg: foundationStack.network.albSg,
  repository: foundationStack.repository,
  mediaBucket: foundationStack.mediaBucket,
  mediaConvertRole: foundationStack.mediaConvertRole,
  mediaSigningPublicKeyId: foundationStack.mediaSigningPublicKeyId,
  uploadsBucket: foundationStack.uploadsBucket,
  hostedZone: foundationStack.hostedZone,
  originCertificate: foundationStack.originCertificate,
  jwtSecret: foundationStack.jwtSecret,
  originVerifySecret: foundationStack.originVerifySecret,
  databaseCredentialsSecret: foundationStack.database.secret,
  alertTopic: foundationStack.alertTopic.topic,
  stackName: `${prefix}App`,
  env: { account: config.account, region: config.region },
});
appStack.addStackDependency(foundationStack);
