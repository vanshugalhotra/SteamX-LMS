import { App, aws_certificatemanager as acm } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it, vi } from 'vitest';
import { FoundationStack } from '../lib/foundation-stack.js';
import { stagingConfig } from '../lib/environments/staging.js';

const alertEmails = ['oncall@example.com', 'lead@example.com'];
// What a production config must set for data protection (INFRA-14).
const PRODUCTION_SHAPED_DATA = {
  protectData: true,
  dbBackupRetentionDays: 14,
  dbFinalSnapshotOnDelete: true,
};
const testAccount = '123456789012';
vi.setConfig({ testTimeout: 30000 });

function createFoundationStack(
  protectData = false,
  mediaSigningPublicKeyPem = stagingConfig.mediaSigningPublicKeyPem,
  localDev = false,
) {
  const account = testAccount;
  const config = {
    ...stagingConfig,
    account,
    mediaSigningPublicKeyPem,
    ...(protectData ? PRODUCTION_SHAPED_DATA : {}),
  };
  const app = new App({
    context: {
      'hosted-zone:account=123456789012:domainName=version26.in:region=ap-south-1': {
        Id: 'Z1234567890',
        Name: 'version26.in',
      },
    },
  });
  const edgeCertificate = acm.Certificate.fromCertificateArn(
    app,
    'EdgeCertificate',
    `arn:aws:acm:us-east-1:${account}:certificate/12345678-1234-1234-1234-123456789012`,
  );
  const stack = new FoundationStack(app, 'SteamxStagingFoundation', config, {
    stackName: 'SteamxStagingFoundation',
    env: { account, region: config.region },
    edgeCertificate,
    edgeWebAclArn: `arn:aws:wafv2:us-east-1:${account}:global/webacl/steamx-staging-edge-protection/12345678-1234-1234-1234-123456789012`,
    localDev,
    alertEmails,
    crossRegionReferences: true,
  });
  return { stack, template: Template.fromStack(stack) };
}

function hasSubnetName(subnet: unknown, name: string): boolean {
  const tags = getProperties(subnet).Tags;
  return (
    Array.isArray(tags) &&
    tags.some(
      (tag) =>
        typeof tag === 'object' &&
        tag !== null &&
        'Key' in tag &&
        'Value' in tag &&
        tag.Key === 'aws-cdk:subnet-name' &&
        tag.Value === name,
    )
  );
}

function getProperties(resource: unknown): Record<string, unknown> {
  if (typeof resource !== 'object' || resource === null || !('Properties' in resource)) {
    throw new Error('Expected a CloudFormation resource with properties.');
  }
  const properties = resource.Properties;
  if (typeof properties !== 'object' || properties === null) {
    throw new Error('Expected CloudFormation resource properties.');
  }
  return properties as Record<string, unknown>;
}

function getReferenceId(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('Ref' in value)) {
    return undefined;
  }
  const reference = (value as { Ref?: unknown }).Ref;
  return typeof reference === 'string' ? reference : undefined;
}

function getSecurityGroup(template: Template, description: string) {
  const groups = Object.entries(template.findResources('AWS::EC2::SecurityGroup')).filter(
    ([, resource]) => resource.Properties.GroupDescription === description,
  );
  expect(groups).toHaveLength(1);
  const group = groups[0];
  if (!group) {
    throw new Error(`Expected security group with description "${description}".`);
  }
  return { logicalId: group[0], properties: group[1].Properties };
}

function getIngressGroupId(rule: unknown): string | undefined {
  const groupId = getProperties(rule).GroupId;
  if (typeof groupId !== 'object' || groupId === null || !('Fn::GetAtt' in groupId)) {
    return undefined;
  }
  const attributes = (groupId as { 'Fn::GetAtt'?: unknown })['Fn::GetAtt'];
  return Array.isArray(attributes) && typeof attributes[0] === 'string' ? attributes[0] : undefined;
}

describe('FoundationStack', () => {
  it('creates a replacement public-key resource when the configured signing key changes', () => {
    const currentTemplate = createFoundationStack().template;
    const rotatedPem = stagingConfig.mediaSigningPublicKeyPem.replace('MIIB', 'MIIA');
    const rotatedTemplate = createFoundationStack(false, rotatedPem).template;

    const currentPublicKeyId = Object.keys(
      currentTemplate.findResources('AWS::CloudFront::PublicKey'),
    )[0];
    const rotatedPublicKeyId = Object.keys(
      rotatedTemplate.findResources('AWS::CloudFront::PublicKey'),
    )[0];

    expect(currentPublicKeyId).toBeDefined();
    expect(rotatedPublicKeyId).toBeDefined();
    expect(rotatedPublicKeyId).not.toBe(currentPublicKeyId);
  });

  it('creates the staging PostgreSQL database with the expected storage, backup, and deletion settings', () => {
    const { template } = createFoundationStack();
    const instances = Object.values(template.findResources('AWS::RDS::DBInstance'));
    expect(instances).toHaveLength(1);
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Delete',
      Properties: {
        DBInstanceClass: 'db.t4g.micro',
        Engine: 'postgres',
        EngineVersion: '18',
        MultiAZ: false,
        StorageEncrypted: true,
        PubliclyAccessible: false,
        StorageType: 'gp3',
        AllocatedStorage: '20',
        MaxAllocatedStorage: stagingConfig.dbMaxAllocatedStorageGb,
        BackupRetentionPeriod: stagingConfig.dbBackupRetentionDays,
        DeletionProtection: false,
        PreferredBackupWindow: '19:00-19:30',
        PreferredMaintenanceWindow: 'sun:20:00-sun:20:30',
      },
    });

    const parameterGroups = Object.values(template.findResources('AWS::RDS::DBParameterGroup'));
    expect(parameterGroups).toHaveLength(1);
    expect(parameterGroups[0]?.Properties).toMatchObject({
      Family: 'postgres18',
      Parameters: {
        'rds.force_ssl': '1',
      },
    });
  });
  it('places the database in isolated subnets and attaches only the database security group', () => {
    const { template } = createFoundationStack();
    const isolatedSubnetIds = new Set(
      Object.entries(template.findResources('AWS::EC2::Subnet'))
        .filter(([, subnet]) => hasSubnetName(subnet, 'isolated'))
        .map(([id]) => id),
    );
    const dbSubnetGroups = Object.values(template.findResources('AWS::RDS::DBSubnetGroup'));
    expect(dbSubnetGroups).toHaveLength(1);
    const subnetIds = getProperties(dbSubnetGroups[0]).SubnetIds;
    expect(Array.isArray(subnetIds)).toBe(true);
    if (!Array.isArray(subnetIds)) {
      throw new Error('Expected the database subnet group to contain subnet IDs.');
    }
    const dbSubnetIds = new Set(subnetIds.map(getReferenceId));
    expect(dbSubnetIds.size).toBe(2);
    expect([...dbSubnetIds].every((id) => id !== undefined && isolatedSubnetIds.has(id))).toBe(
      true,
    );

    const db = getSecurityGroup(template, 'Allow PostgreSQL traffic only from ECS tasks.');
    const instances = Object.values(template.findResources('AWS::RDS::DBInstance'));
    expect(instances).toHaveLength(1);
    expect(instances[0]?.Properties?.VPCSecurityGroups).toEqual([
      { 'Fn::GetAtt': [db.logicalId, 'GroupId'] },
    ]);
  });

  it('generates credentials without a fixed secret name or URL-unsafe characters', () => {
    const { template } = createFoundationStack();
    const secrets = Object.values(template.findResources('AWS::SecretsManager::Secret'));
    // Foundation: JWT, OriginVerify, DB credentials = 3 secrets
    expect(secrets.length).toBeGreaterThanOrEqual(3);
    const credentialsSecret = secrets.find(
      (secret) => secret.Properties?.GenerateSecretString?.SecretStringTemplate !== undefined,
    );
    expect(credentialsSecret?.Properties).not.toHaveProperty('Name');
    expect(credentialsSecret?.Properties?.GenerateSecretString).toMatchObject({
      SecretStringTemplate: JSON.stringify({ username: 'steamx_owner' }),
    });
    // The ExcludeCharacters is validated by the database.spec.ts; skip string-literal escaping here.
  });

  it('creates a two-AZ VPC with public and isolated subnets and no NAT gateways', () => {
    const { template } = createFoundationStack();
    template.resourceCountIs('AWS::EC2::VPC', 1);
    template.hasResourceProperties('AWS::EC2::VPC', { CidrBlock: '10.0.0.0/16' });
    template.resourceCountIs('AWS::EC2::NatGateway', 0);
    template.resourceCountIs('AWS::EC2::InternetGateway', 1);

    const subnets = Object.values(template.findResources('AWS::EC2::Subnet'));
    expect(subnets).toHaveLength(4);
    expect(subnets.filter((subnet) => hasSubnetName(subnet, 'public'))).toHaveLength(2);
    expect(subnets.filter((subnet) => hasSubnetName(subnet, 'isolated'))).toHaveLength(2);
    expect(new Set(subnets.map((subnet) => subnet.Properties.AvailabilityZone)).size).toBe(2);
    expect(subnets.every((subnet) => subnet.Properties.CidrBlock.endsWith('/24'))).toBe(true);
  });

  it('does not add internet routes to isolated subnet route tables', () => {
    const { template } = createFoundationStack();
    const isolatedSubnetIds = new Set(
      Object.entries(template.findResources('AWS::EC2::Subnet'))
        .filter(([, subnet]) => hasSubnetName(subnet, 'isolated'))
        .map(([id]) => id),
    );
    const isolatedRouteTableIds = new Set(
      Object.values(template.findResources('AWS::EC2::SubnetRouteTableAssociation'))
        .filter((association) =>
          isolatedSubnetIds.has(getReferenceId(association.Properties.SubnetId) ?? ''),
        )
        .map((association) => getReferenceId(association.Properties.RouteTableId))
        .filter((id): id is string => id !== undefined),
    );
    const internetRoutes = Object.values(template.findResources('AWS::EC2::Route')).filter(
      (route) =>
        isolatedRouteTableIds.has(getReferenceId(route.Properties.RouteTableId) ?? '') &&
        route.Properties.DestinationCidrBlock === '0.0.0.0/0',
    );

    expect(isolatedRouteTableIds.size).toBe(2);
    expect(internetRoutes).toHaveLength(0);
  });

  it('allows HTTPS to the ALB only from a prefix list', () => {
    const { template } = createFoundationStack();
    const alb = getSecurityGroup(
      template,
      'Allow HTTPS from the CloudFront origin-facing network.',
    );
    const ingressRules = Object.values(template.findResources('AWS::EC2::SecurityGroupIngress'));
    const albIngress = ingressRules.filter((rule) => getIngressGroupId(rule) === alb.logicalId);

    expect(albIngress).toHaveLength(1);
    expect(albIngress[0]?.Properties).toMatchObject({
      IpProtocol: 'tcp',
      FromPort: 443,
      ToPort: 443,
      SourcePrefixListId: 'pl-xxxxxxxx',
    });
  });

  it('allows DB ingress only from the ECS security group', () => {
    const { template } = createFoundationStack();
    const ecs = getSecurityGroup(
      template,
      'Allow API traffic only from the application load balancer.',
    );
    const db = getSecurityGroup(template, 'Allow PostgreSQL traffic only from ECS tasks.');
    const ingressRules = Object.values(template.findResources('AWS::EC2::SecurityGroupIngress'));
    const dbIngress = ingressRules.filter((rule) => getIngressGroupId(rule) === db.logicalId);

    expect(dbIngress).toHaveLength(1);
    expect(dbIngress[0]?.Properties).toMatchObject({
      IpProtocol: 'tcp',
      FromPort: 5432,
      ToPort: 5432,
      SourceSecurityGroupId: { 'Fn::GetAtt': [ecs.logicalId, 'GroupId'] },
    });
    expect(db.properties.SecurityGroupEgress).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ CidrIp: '0.0.0.0/0' })]),
    );
  });

  it('creates exactly one named monthly budget that notifies the alert topic', () => {
    const { template } = createFoundationStack();
    // The topic, not the emails: changing a budget's subscribers replaces it, which fails on its fixed name.
    const budgetSubscribers = [
      { SubscriptionType: 'SNS', Address: { Ref: Match.stringLikeRegexp('^AlertsTopic') } },
    ];
    template.resourceCountIs('AWS::Budgets::Budget', 1);
    template.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: {
        BudgetName: 'steamx-staging-monthly-budget',
        BudgetLimit: { Amount: 25, Unit: 'USD' },
        TimeUnit: 'MONTHLY',
        BudgetType: 'COST',
      },
      NotificationsWithSubscribers: [
        {
          Notification: {
            NotificationType: 'ACTUAL',
            ComparisonOperator: 'GREATER_THAN',
            Threshold: 50,
            ThresholdType: 'PERCENTAGE',
          },
          Subscribers: budgetSubscribers,
        },
        {
          Notification: {
            NotificationType: 'ACTUAL',
            ComparisonOperator: 'GREATER_THAN',
            Threshold: 80,
            ThresholdType: 'PERCENTAGE',
          },
          Subscribers: budgetSubscribers,
        },
        {
          Notification: {
            NotificationType: 'FORECASTED',
            ComparisonOperator: 'GREATER_THAN',
            Threshold: 100,
            ThresholdType: 'PERCENTAGE',
          },
          Subscribers: budgetSubscribers,
        },
      ],
    });
  });

  it('creates one alert topic with an email subscription per configured address', () => {
    const { template } = createFoundationStack();
    template.resourceCountIs('AWS::SNS::Topic', 1);
    template.hasResourceProperties('AWS::SNS::Topic', { TopicName: 'steamx-staging-alerts' });
    template.resourceCountIs('AWS::SNS::Subscription', alertEmails.length);
    for (const email of alertEmails) {
      template.hasResourceProperties('AWS::SNS::Subscription', {
        Protocol: 'email',
        Endpoint: email,
        TopicArn: { Ref: Match.stringLikeRegexp('^AlertsTopic') },
      });
    }
  });

  it('lets only CloudWatch and Budgets from this account publish to the alert topic', () => {
    const { template } = createFoundationStack();
    template.resourceCountIs('AWS::SNS::TopicPolicy', 1);
    template.hasResourceProperties('AWS::SNS::TopicPolicy', {
      PolicyDocument: {
        Statement: [
          {
            Effect: 'Allow',
            Action: 'sns:Publish',
            Principal: { Service: ['cloudwatch.amazonaws.com', 'budgets.amazonaws.com'] },
            Condition: { StringEquals: { 'aws:SourceAccount': testAccount } },
          },
        ],
      },
    });
  });

  it('alarms on database CPU, free storage and connections using the configured thresholds', () => {
    const { template } = createFoundationStack();
    const thresholds = stagingConfig.alarms;
    const topicActions = [{ Ref: Match.stringLikeRegexp('^AlertsTopic') }];
    const expected = [
      {
        AlarmName: 'steamx-staging-db-cpu',
        MetricName: 'CPUUtilization',
        Threshold: thresholds.dbCpuPercent,
        ComparisonOperator: 'GreaterThanThreshold',
        EvaluationPeriods: 3,
      },
      {
        AlarmName: 'steamx-staging-db-free-storage',
        MetricName: 'FreeStorageSpace',
        Statistic: 'Minimum',
        Threshold: thresholds.dbFreeStorageGb * 1024 ** 3,
        ComparisonOperator: 'LessThanThreshold',
        EvaluationPeriods: 1,
      },
      {
        AlarmName: 'steamx-staging-db-connections',
        MetricName: 'DatabaseConnections',
        Statistic: 'Maximum',
        Threshold: thresholds.dbConnections,
        ComparisonOperator: 'GreaterThanThreshold',
        EvaluationPeriods: 3,
      },
    ];

    template.resourceCountIs('AWS::CloudWatch::Alarm', expected.length);
    for (const alarm of expected) {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        ...alarm,
        Namespace: 'AWS/RDS',
        Period: 300,
        // A stopped staging database sends no metrics and must stay quiet.
        TreatMissingData: 'notBreaching',
        AlarmActions: topicActions,
        OKActions: topicActions,
      });
    }
  });

  it('creates the API repository with scan-on-push and a ten-image lifecycle limit', () => {
    const { template } = createFoundationStack();
    const repositories = Object.values(template.findResources('AWS::ECR::Repository'));
    expect(repositories).toHaveLength(1);
    expect(repositories[0]?.Properties).toMatchObject({
      RepositoryName: 'steamx-staging-api',
      ImageScanningConfiguration: { ScanOnPush: true },
      ImageTagMutability: 'IMMUTABLE',
      EmptyOnDelete: true,
    });
    expect(repositories[0]?.Properties?.LifecyclePolicy).toMatchObject({
      LifecyclePolicyText: expect.stringContaining('"countNumber":10'),
    });
    expect(repositories[0]?.DeletionPolicy).toBe('Delete');
    expect(repositories[0]?.UpdateReplacePolicy).toBe('Delete');
    template.hasOutput('ApiRepositoryName', {});
    template.hasOutput('ApiRepositoryUri', {});
  });

  it('retains the API repository when environment data protection is enabled', () => {
    const { template } = createFoundationStack(true);
    const repositories = Object.values(template.findResources('AWS::ECR::Repository'));
    expect(repositories).toHaveLength(1);
    expect(repositories[0]).toMatchObject({
      DeletionPolicy: 'Retain',
      UpdateReplacePolicy: 'Retain',
      Properties: { EmptyOnDelete: false },
    });
  });

  it('creates a DNS-validated origin certificate and unnamed generated secrets', () => {
    const { template } = createFoundationStack();
    template.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'origin.version26.in',
      DomainValidationOptions: [{ DomainName: 'origin.version26.in', HostedZoneId: 'Z1234567890' }],
      ValidationMethod: 'DNS',
    });
    const secrets = Object.values(template.findResources('AWS::SecretsManager::Secret'));
    // None of the secrets should have a fixed Name
    expect(secrets.every((secret) => secret.Properties?.Name === undefined)).toBe(true);
    const generatedSecrets = secrets.filter(
      (s) => s.Properties?.GenerateSecretString?.ExcludePunctuation === true,
    );
    expect(
      generatedSecrets.map((s) => s.Properties.GenerateSecretString.PasswordLength).sort(),
    ).toEqual([40, 64]);
    template.hasOutput('OriginVerifySecretArn', {});
  });

  it('shares the external GitHub OIDC provider between frontend and backend deploy roles', () => {
    const { template } = createFoundationStack();
    template.resourceCountIs('Custom::AWSCDKOpenIdConnectProvider', 0);
    template.resourceCountIs('AWS::IAM::OIDCProvider', 0);

    const providerArn =
      'arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com';
    const rolePrincipals = Object.values(template.findResources('AWS::IAM::Role'))
      .filter((role) =>
        ['steamx-staging-frontend-deploy', 'steamx-staging-backend-deploy'].includes(
          role.Properties.RoleName,
        ),
      )
      .map((role) => role.Properties.AssumeRolePolicyDocument.Statement[0]?.Principal.Federated);

    expect(rolePrincipals).toEqual([providerArn, providerArn]);
    template.hasOutput('BackendDeployRoleArn', {});
  });

  it('creates the CloudFront distribution, routed behaviors, OAC policy, and app alias', () => {
    const { template } = createFoundationStack();
    const distributionResources = template.findResources('AWS::CloudFront::Distribution');
    const distributionLogicalId = Object.keys(distributionResources)[0];
    const distributions = Object.values(distributionResources);
    expect(distributions).toHaveLength(1);
    expect(distributionLogicalId).toBeDefined();

    const distributionConfig = distributions[0]?.Properties?.DistributionConfig as {
      Aliases: string[];
      DefaultCacheBehavior: {
        AllowedMethods: string[];
        CachePolicyId: string;
        ResponseHeadersPolicyId: string;
        ViewerProtocolPolicy: string;
      };
      WebACLId: string;
      ViewerCertificate: {
        AcmCertificateArn: string;
        MinimumProtocolVersion: string;
      };
      CacheBehaviors: Array<{
        AllowedMethods: string[];
        CachePolicyId: string;
        OriginRequestPolicyId: string;
        PathPattern: string;
        TargetOriginId: string;
        TrustedKeyGroups?: string[];
        ViewerProtocolPolicy: string;
        FunctionAssociations?: Array<{ EventType: string }>;
      }>;
      Origins: Array<Record<string, unknown>>;
      CustomErrorResponses?: unknown[];
      PriceClass?: string;
    };
    expect(distributionConfig.Aliases).toEqual(['learn.version26.in']);
    expect(distributionConfig.WebACLId).toContain(
      'arn:aws:wafv2:us-east-1:123456789012:global/webacl/steamx-staging-edge-protection/',
    );
    expect(distributionConfig.ViewerCertificate).toMatchObject({
      AcmCertificateArn:
        'arn:aws:acm:us-east-1:123456789012:certificate/12345678-1234-1234-1234-123456789012',
      MinimumProtocolVersion: 'TLSv1.2_2021',
    });
    expect(distributionConfig.DefaultCacheBehavior).toMatchObject({
      AllowedMethods: ['GET', 'HEAD'],
      CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6',
      ResponseHeadersPolicyId: '67f7725c-6f97-4210-82d7-5512b31e9d03',
      ViewerProtocolPolicy: 'redirect-to-https',
    });
    expect(JSON.stringify(distributionConfig.DefaultCacheBehavior)).toContain('viewer-request');

    const spaOrigin = distributionConfig.Origins.find((origin) => origin.OriginPath === '/spa');
    expect(spaOrigin).toMatchObject({
      OriginPath: '/spa',
      S3OriginConfig: { OriginAccessIdentity: '' },
    });
    expect(spaOrigin?.OriginAccessControlId).toBeDefined();
    const mediaBehavior = distributionConfig.CacheBehaviors.find(
      (behavior) => behavior.PathPattern === '/media/*',
    );
    expect(mediaBehavior).toMatchObject({
      AllowedMethods: ['GET', 'HEAD'],
      CachePolicyId: '658327ea-f89d-4fab-a63d-7e88639e58f6',
      ViewerProtocolPolicy: 'https-only',
      TrustedKeyGroups: expect.any(Array),
      FunctionAssociations: [{ EventType: 'viewer-request' }],
    });
    expect(mediaBehavior?.TrustedKeyGroups).toHaveLength(1);
    expect(mediaBehavior?.FunctionAssociations).toHaveLength(1);
    expect(
      distributionConfig.Origins.find((origin) => origin.OriginPath === '/assets'),
    ).toMatchObject({
      OriginPath: '/assets',
      S3OriginConfig: { OriginAccessIdentity: '' },
    });

    expect(distributionConfig.CacheBehaviors.map((behavior) => behavior.PathPattern)).toEqual([
      '/api/*',
      '/media/*',
    ]);
    expect(
      distributionConfig.CacheBehaviors.some((behavior) =>
        behavior.PathPattern.startsWith('/health/'),
      ),
    ).toBe(false);
    const apiBehavior = distributionConfig.CacheBehaviors.find(
      (behavior) => behavior.PathPattern === '/api/*',
    );
    expect(apiBehavior).toMatchObject({
      CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
      OriginRequestPolicyId: 'b689b0a8-53d0-40ab-baf2-68738e2966ac',
      ViewerProtocolPolicy: 'https-only',
    });
    expect([...apiBehavior!.AllowedMethods].sort()).toEqual(
      ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'].sort(),
    );

    const apiOrigin = distributionConfig.Origins.find(
      (origin) => origin.DomainName === 'origin.version26.in',
    );
    expect(apiOrigin).toMatchObject({
      CustomOriginConfig: { OriginProtocolPolicy: 'https-only' },
      OriginCustomHeaders: [{ HeaderName: 'X-Origin-Verify' }],
    });
    expect(JSON.stringify(apiOrigin?.OriginCustomHeaders)).toContain('{{resolve:secretsmanager:');
    expect(
      Object.values(template.findResources('AWS::CloudFront::OriginAccessControl')),
    ).toHaveLength(1);
    template.resourceCountIs('AWS::CloudFront::PublicKey', 1);
    template.resourceCountIs('AWS::CloudFront::KeyGroup', 1);
    template.resourceCountIs('AWS::CloudFront::Function', 3);
    // Maintenance: pages and the API both read the one flag store.
    expect(apiBehavior?.FunctionAssociations).toMatchObject([{ EventType: 'viewer-request' }]);
    template.resourceCountIs('AWS::CloudFront::KeyValueStore', 1);
    const flagReaders = Object.values(template.findResources('AWS::CloudFront::Function')).filter(
      (fn) => fn.Properties?.FunctionConfig.KeyValueStoreAssociations?.length === 1,
    );
    expect(flagReaders).toHaveLength(2);
    template.hasOutput('MaintenanceStoreArn', {});
    expect(
      Object.keys(template.findResources('AWS::CloudFront::CloudFrontOriginAccessIdentity')),
    ).toHaveLength(0);

    const bucketPolicies = Object.values(template.findResources('AWS::S3::BucketPolicy'));
    const distributionPolicy = bucketPolicies.find((policy) =>
      JSON.stringify(policy.Properties?.PolicyDocument).includes('cloudfront.amazonaws.com'),
    );
    expect(distributionPolicy).toBeDefined();
    expect(JSON.stringify(distributionPolicy?.Properties?.PolicyDocument)).toContain(
      'AWS:SourceArn',
    );
    expect(JSON.stringify(distributionPolicy?.Properties?.PolicyDocument)).toContain(
      `"Ref":"${distributionLogicalId}"`,
    );
    expect(JSON.stringify(distributionPolicy?.Properties?.PolicyDocument)).toContain('spa/*');
    expect(JSON.stringify(distributionPolicy?.Properties?.PolicyDocument)).toContain('assets/*');
    const distributionStatements = (
      distributionPolicy?.Properties?.PolicyDocument as {
        Statement: Array<{ Action?: string | string[]; Resource?: unknown }>;
      }
    ).Statement.filter((statement) => JSON.stringify(statement.Action).includes('s3:GetObject'));
    expect(distributionStatements).toHaveLength(2);
    expect(distributionStatements.map((statement) => JSON.stringify(statement.Resource))).toEqual(
      expect.arrayContaining([
        expect.stringContaining('spa/*'),
        expect.stringContaining('assets/*'),
      ]),
    );
    expect(JSON.stringify(distributionStatements)).not.toContain('bucket/*');
    expect(distributionConfig.CustomErrorResponses).toBeUndefined();
    expect(distributionConfig.PriceClass).toBeUndefined();
    const appAlias = Object.values(template.findResources('AWS::Route53::RecordSet')).find(
      (record) => record.Properties?.Name === 'learn.version26.in.',
    );
    expect(appAlias?.Properties).toMatchObject({
      Name: 'learn.version26.in.',
      Type: 'A',
    });
    expect(JSON.stringify(appAlias?.Properties?.AliasTarget)).toContain(distributionLogicalId);
    template.hasOutput('DistributionId', {});
    template.hasOutput('DistributionDomainName', {});
    template.hasOutput('MediaSigningPublicKeyId', {});
    template.hasOutput('AppUrl', {});
    template.hasOutput('FrontendDeployRoleArn', {});
  });

  it('applies project and environment tags to the stack', () => {
    const { stack, template } = createFoundationStack();
    expect(stack.tags.tagValues()).toMatchObject({
      project: 'steamx',
      environment: 'staging',
    });
    template.hasResourceProperties('AWS::Budgets::Budget', {
      ResourceTags: [
        { Key: 'project', Value: 'steamx' },
        { Key: 'environment', Value: 'staging' },
      ],
    });
  });

  it('creates two private, versioned buckets with the required lifecycle and CORS', () => {
    const { template } = createFoundationStack();
    const buckets = Object.values(template.findResources('AWS::S3::Bucket'));
    expect(buckets).toHaveLength(2);
    let pendingSubmissionLifecycleCount = 0;

    for (const bucket of buckets) {
      expect(bucket.Properties).toMatchObject({
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [
            { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
          ],
        },
        VersioningConfiguration: { Status: 'Enabled' },
      });
      const lifecycleRules = (
        bucket.Properties?.LifecycleConfiguration as { Rules: Array<Record<string, unknown>> }
      ).Rules;
      expect(
        lifecycleRules.some(
          (rule) =>
            rule.AbortIncompleteMultipartUpload !== undefined &&
            rule.ExpiredObjectDeleteMarker === true &&
            JSON.stringify(rule.NoncurrentVersionExpiration) ===
              JSON.stringify({ NoncurrentDays: 30 }),
        ),
      ).toBe(true);
      const pendingRule = lifecycleRules.find((rule) =>
        JSON.stringify(rule).includes('submission-state'),
      );
      if (pendingRule) {
        pendingSubmissionLifecycleCount += 1;
        const encodedRule = JSON.stringify(pendingRule);
        expect(encodedRule).toContain('submissions/');
        expect(encodedRule).toContain('pending');
        expect(pendingRule.ExpirationInDays).toBe(1);
        expect(pendingRule.NoncurrentVersionExpiration).toEqual({ NoncurrentDays: 1 });
      }

      const cors = bucket.Properties?.CorsConfiguration as {
        CorsRules: Array<{
          AllowedHeaders: string[];
          AllowedMethods: string[];
          AllowedOrigins: string[];
          ExposedHeaders: string[];
          MaxAge: number;
        }>;
      };
      expect(cors.CorsRules).toHaveLength(1);
      const rule = cors.CorsRules[0];
      expect(rule).toBeDefined();
      expect(rule?.AllowedHeaders).toEqual([
        'Content-Type',
        'Content-Length',
        'If-None-Match',
        'Range',
        'x-amz-tagging',
      ]);
      expect(rule?.AllowedMethods).toEqual(['PUT', 'GET', 'HEAD']);
      expect(rule?.ExposedHeaders).toEqual(['ETag', 'Content-Disposition']);
      expect(rule?.MaxAge).toBe(3000);
      expect(lifecycleRules.filter((entry) => entry.ExpirationInDays !== undefined).length).toBe(
        pendingRule ? 1 : 0,
      );
      const allowedOrigins = rule?.AllowedOrigins;
      expect(allowedOrigins).toBeDefined();
      expect(allowedOrigins).toEqual([stagingConfig.appOrigin]);
    }
    expect(pendingSubmissionLifecycleCount).toBe(1);

    const secureBucketPolicies = Object.values(template.findResources('AWS::S3::BucketPolicy'));
    expect(secureBucketPolicies.length).toBeGreaterThanOrEqual(2);
    for (const bucketPolicy of secureBucketPolicies) {
      const policyDocument = bucketPolicy.Properties?.PolicyDocument as {
        Statement: Array<{
          Condition?: { Bool?: { 'aws:SecureTransport'?: string } };
          Effect: string;
        }>;
      };
      expect(
        policyDocument.Statement.some(
          (statement) =>
            statement.Effect === 'Deny' &&
            statement.Condition?.Bool?.['aws:SecureTransport'] === 'false',
        ),
      ).toBe(true);
    }
  });

  it('omits local development resources by default', () => {
    const { template } = createFoundationStack();
    template.resourceCountIs('AWS::IAM::User', 0);
    template.resourceCountIs('AWS::IAM::AccessKey', 0);
    expect(template.toJSON().Outputs).not.toHaveProperty('LocalDevUserName');
  });

  it('includes scoped local development access only when enabled', () => {
    const { template } = createFoundationStack(false, undefined, true);
    template.resourceCountIs('AWS::IAM::AccessKey', 0);
    template.hasResourceProperties('AWS::IAM::User', {
      UserName: 'steamx-staging-local-dev',
    });
    template.hasOutput('LocalDevUserName', {});

    const buckets = template.findResources('AWS::S3::Bucket');
    const bucketIds = Object.keys(buckets);
    expect(bucketIds).toHaveLength(2);

    // Find the IAM policy that references buckets (local-dev user policy)
    const policyResources = Object.values(template.findResources('AWS::IAM::Policy'));
    const userEntry = Object.entries(template.findResources('AWS::IAM::User')).find(
      ([, user]) => user.Properties.UserName === 'steamx-staging-local-dev',
    );
    expect(userEntry).toBeDefined();
    const userId = userEntry?.[0];
    expect(userId).toBeDefined();
    const userPolicy = policyResources.find((policy) =>
      JSON.stringify(policy.Properties).includes(userId ?? ''),
    );
    expect(userPolicy).toBeDefined();
    const policyDocument = userPolicy?.Properties?.PolicyDocument as {
      Statement: Array<{
        Action: string | string[];
        Resource: unknown;
        Condition?: { StringEquals?: Record<string, unknown> };
      }>;
    };
    const policyJson = JSON.stringify(policyDocument);
    for (const logicalId of bucketIds) {
      expect(policyJson).toContain(logicalId);
    }
    expect(policyJson).toContain('assets/*');
    expect(policyJson).toContain('submissions/*');
    const actionNames = (statement: (typeof policyDocument.Statement)[number]): string[] =>
      Array.isArray(statement.Action) ? statement.Action : [statement.Action];
    const mediaConvertStatements = policyDocument.Statement.filter((statement) =>
      actionNames(statement).some((action) =>
        ['mediaconvert:CreateJob', 'mediaconvert:GetJob', 'iam:PassRole'].includes(action),
      ),
    );
    expect(mediaConvertStatements).toHaveLength(3);
    const mediaConvertByAction = new Map(
      mediaConvertStatements.map((statement) => [actionNames(statement)[0], statement]),
    );
    expect([...mediaConvertByAction.keys()].sort()).toEqual(
      ['iam:PassRole', 'mediaconvert:CreateJob', 'mediaconvert:GetJob'].sort(),
    );
    expect(JSON.stringify(mediaConvertByAction.get('mediaconvert:CreateJob')?.Resource)).toContain(
      `:mediaconvert:ap-south-1:${testAccount}:queues/Default`,
    );
    expect(JSON.stringify(mediaConvertByAction.get('mediaconvert:GetJob')?.Resource)).toContain(
      `:mediaconvert:ap-south-1:${testAccount}:jobs/*`,
    );
    expect([...actionNames(mediaConvertByAction.get('mediaconvert:GetJob')!)].sort()).toEqual(
      ['mediaconvert:CancelJob', 'mediaconvert:GetJob'].sort(),
    );
    const passRole = mediaConvertByAction.get('iam:PassRole');
    expect(JSON.stringify(passRole?.Resource)).toContain('MediaConvertRole');
    expect(passRole?.Condition).toEqual({
      StringEquals: { 'iam:PassedToService': 'mediaconvert.amazonaws.com' },
    });
    expect(policyJson).not.toContain('secretsmanager:GetSecretValue');
    expect(policyJson).not.toContain(stagingConfig.mediaSigningPrivateKeySecretName);
    expect(
      mediaConvertStatements.every(
        (statement) => !JSON.stringify(statement.Resource).includes('"*"'),
      ),
    ).toBe(true);

    for (const bucket of Object.values(buckets)) {
      const cors = bucket.Properties?.CorsConfiguration as {
        CorsRules: Array<{ AllowedOrigins: string[] }>;
      };
      expect(cors.CorsRules[0]?.AllowedOrigins).toEqual([
        stagingConfig.appOrigin,
        'http://localhost:3000',
        'http://localhost:5173',
      ]);
    }
  });

  it('creates a scoped MediaConvert service role for the media bucket', () => {
    const { template } = createFoundationStack();
    const roleEntries = Object.entries(template.findResources('AWS::IAM::Role')).filter(
      ([, role]) =>
        JSON.stringify(role.Properties.AssumeRolePolicyDocument).includes(
          'mediaconvert.amazonaws.com',
        ),
    );
    expect(roleEntries).toHaveLength(1);
    const roleEntry = roleEntries[0];
    if (!roleEntry) {
      throw new Error('Expected the MediaConvert service role.');
    }
    const [roleId, role] = roleEntry;
    expect(role.Properties.RoleName).toBeUndefined();
    expect(role.Properties.AssumeRolePolicyDocument).toEqual({
      Statement: [
        {
          Action: 'sts:AssumeRole',
          Effect: 'Allow',
          Principal: { Service: 'mediaconvert.amazonaws.com' },
          Condition: { StringEquals: { 'aws:SourceAccount': testAccount } },
        },
      ],
      Version: '2012-10-17',
    });

    const attachedPolicies = Object.values(template.findResources('AWS::IAM::Policy')).filter(
      (policy) =>
        JSON.stringify(policy.Properties).includes(roleId) &&
        JSON.stringify(policy.Properties.PolicyDocument).includes('/assets/*/hls/*'),
    );
    expect(attachedPolicies).toHaveLength(1);
    const policyDocument = attachedPolicies[0]?.Properties.PolicyDocument as {
      Statement: Array<{ Action: string | string[]; Resource: unknown }>;
    };
    expect(policyDocument.Statement).toHaveLength(2);
    const statementsByAction = new Map(
      policyDocument.Statement.map((statement) => [
        Array.isArray(statement.Action) ? statement.Action[0] : statement.Action,
        statement,
      ]),
    );
    expect([...statementsByAction.keys()].sort()).toEqual(['s3:GetObject', 's3:PutObject']);
    const getObjectResource = JSON.stringify(statementsByAction.get('s3:GetObject')?.Resource);
    const putObjectResource = JSON.stringify(statementsByAction.get('s3:PutObject')?.Resource);
    expect(getObjectResource).toContain('/assets/*');
    expect(putObjectResource).toContain('/assets/*/hls/*');
    expect(putObjectResource.replace('/assets/*/hls/*', '/assets/*')).toBe(getObjectResource);
    expect(
      policyDocument.Statement.every(
        (statement) => !JSON.stringify(statement.Resource).includes('"*"'),
      ),
    ).toBe(true);
    template.hasOutput('MediaConvertRoleArn', {});
  });

  it('has no reference to AppStack resources', () => {
    const { template } = createFoundationStack();
    // Foundation should not contain ECS service, cluster, ALB, or App-specific resources
    expect(Object.keys(template.findResources('AWS::ECS::Service'))).toHaveLength(0);
    expect(Object.keys(template.findResources('AWS::ECS::Cluster'))).toHaveLength(0);
    expect(
      Object.keys(template.findResources('AWS::ElasticLoadBalancingV2::LoadBalancer')),
    ).toHaveLength(0);
  });
});

describe('protectData flag', () => {
  it('uses DESTROY removal policy for RDS and buckets when protectData is false', () => {
    const { template } = createFoundationStack(false);
    const instances = Object.values(template.findResources('AWS::RDS::DBInstance'));
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Delete',
      Properties: { DeletionProtection: false },
    });
    const buckets = Object.values(template.findResources('AWS::S3::Bucket'));
    for (const bucket of buckets) {
      expect(bucket.DeletionPolicy).toBe('Delete');
    }
  });

  it('keeps staging database deletion settings unchanged', () => {
    const { template } = createFoundationStack(false);
    const instances = Object.values(template.findResources('AWS::RDS::DBInstance'));
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Delete',
      UpdateReplacePolicy: 'Delete',
      Properties: {
        BackupRetentionPeriod: 1,
        PreferredBackupWindow: '19:00-19:30',
        DeleteAutomatedBackups: true,
      },
    });
  });

  it('protects production-shaped data: final snapshot, deletion protection, 7+ days of backups', () => {
    const { template } = createFoundationStack(true);
    const instances = Object.values(template.findResources('AWS::RDS::DBInstance'));
    expect(instances).toHaveLength(1);
    expect(instances[0]).toMatchObject({
      DeletionPolicy: 'Snapshot',
      UpdateReplacePolicy: 'Snapshot',
      Properties: {
        DeletionProtection: true,
        DeleteAutomatedBackups: false,
        BackupRetentionPeriod: PRODUCTION_SHAPED_DATA.dbBackupRetentionDays,
      },
    });
    expect(instances[0]?.Properties?.BackupRetentionPeriod).toBeGreaterThanOrEqual(7);
    const buckets = Object.values(template.findResources('AWS::S3::Bucket'));
    for (const bucket of buckets) {
      expect(bucket.DeletionPolicy).toBe('Retain');
    }
  });

  it('retains the API and PostgreSQL log groups when protectData is true', () => {
    const { template } = createFoundationStack(true);
    const logGroups = Object.values(template.findResources('AWS::Logs::LogGroup'));
    const names = logGroups.map((group) => group.Properties?.LogGroupName);
    expect(names).toEqual(
      expect.arrayContaining(['/steamx/staging/api', '/aws/rds/instance/steamx/postgresql']),
    );
    for (const group of logGroups) {
      expect(group.DeletionPolicy).toBe('Retain');
    }
  });

  it('retains secrets when protectData is true', () => {
    const { template } = createFoundationStack(true);
    const secrets = Object.values(template.findResources('AWS::SecretsManager::Secret'));
    // JWT and OriginVerify secrets should be retained
    const generatedSecrets = secrets.filter(
      (s) => s.Properties?.GenerateSecretString?.ExcludePunctuation === true,
    );
    for (const secret of generatedSecrets) {
      expect(secret.DeletionPolicy).toBe('Retain');
    }
  });
});
