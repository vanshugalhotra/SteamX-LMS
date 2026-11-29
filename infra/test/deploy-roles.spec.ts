import { App, Stack, aws_iam as iam, aws_s3 as s3 } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it, vi } from 'vitest';
import { BackendDeployRole } from '../lib/constructs/backend-deploy-role.js';
import { FrontendDeployRole } from '../lib/constructs/frontend-deploy-role.js';

const account = '123456789012';
const distributionArn = 'arn:aws:cloudfront::123456789012:distribution/EDFDVBD6EXAMPLE';
const foundationStackArn =
  'arn:aws:cloudformation:ap-south-1:123456789012:stack/SteamxStagingFoundation/12345678-1234-1234-1234-123456789012';
const providerArn = `arn:aws:iam::${account}:oidc-provider/token.actions.githubusercontent.com`;
vi.setConfig({ testTimeout: 30000 });

function getObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected an object in the synthesized template.');
  }
  return value as Record<string, unknown>;
}

function getStringList(value: unknown): string[] {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
    return value;
  }
  throw new Error('Expected a string or a list of strings in the synthesized template.');
}

function getResourceList(value: unknown): string[] {
  const resources = Array.isArray(value) ? value : [value];
  return resources.map((resource) => {
    if (typeof resource === 'string') {
      return resource;
    }

    const join = getObject(resource)['Fn::Join'];
    if (!Array.isArray(join) || !Array.isArray(join[1])) {
      throw new Error('Expected an ARN string or joined ARN in the synthesized template.');
    }
    return join[1]
      .map((part) => {
        if (typeof part === 'string') {
          return part;
        }
        const reference = getObject(part).Ref;
        if (reference === 'AWS::Partition') {
          return 'aws';
        }
        throw new Error('Expected the joined ARN to reference only the AWS partition.');
      })
      .join('');
  });
}

function createRoleStack() {
  const app = new App();
  const stack = new Stack(app, 'RoleTestStack', {
    env: { account, region: 'ap-south-1' },
  });
  const mediaBucket = new s3.Bucket(stack, 'MediaBucket', {
    bucketName: 'steamx-test-media',
  });
  const oidcProvider = iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(
    stack,
    'GitHubOidcProvider',
    providerArn,
  );
  new FrontendDeployRole(stack, 'FrontendDeployRole', {
    envName: 'staging',
    githubRepo: 'vanshugalhotra/SteamX-LMS',
    githubOwnerId: '48551590',
    githubRepositoryId: '1402998217',
    oidcProvider,
    mediaBucket,
    distributionArn,
    foundationStackArn,
  });
  new BackendDeployRole(stack, 'BackendDeployRole', {
    envName: 'staging',
    githubRepo: 'vanshugalhotra/SteamX-LMS',
    githubOwnerId: '48551590',
    githubRepositoryId: '1402998217',
    oidcProvider,
    repositoryArn: `arn:aws:ecr:ap-south-1:${account}:repository/steamx-staging-api`,
  });

  return Template.fromStack(stack);
}

function expectDeployPolicy(template: Template): void {
  const roleEntries = Object.entries(template.findResources('AWS::IAM::Role'));
  const roleEntry = roleEntries.find(
    ([, candidate]) => candidate.Properties.RoleName === 'steamx-staging-frontend-deploy',
  );
  expect(roleEntry).toBeDefined();
  const roleLogicalId = roleEntry?.[0];
  if (!roleLogicalId) {
    throw new Error('Expected the fixed-name frontend deploy role.');
  }
  const attachedPolicies = Object.values(template.findResources('AWS::IAM::Policy')).filter(
    (policy) => JSON.stringify(policy.Properties.Roles).includes(roleLogicalId),
  );
  expect(attachedPolicies).toHaveLength(1);
  const policyDocument = getObject(attachedPolicies[0]?.Properties.PolicyDocument);
  const statements = policyDocument.Statement;
  expect(Array.isArray(statements)).toBe(true);
  if (!Array.isArray(statements)) {
    throw new Error('Expected the inline policy to contain statements.');
  }
  expect(statements).toHaveLength(4);

  const byAction = new Map(
    statements.map((statement) => {
      const actionNames = getStringList(getObject(statement).Action).sort();
      return [actionNames.join(','), getObject(statement)];
    }),
  );
  expect([...byAction.keys()].sort()).toEqual(
    [
      'cloudformation:DescribeStacks',
      'cloudfront:CreateInvalidation',
      's3:DeleteObject,s3:PutObject',
      's3:ListBucket',
    ].sort(),
  );

  const mediaBucketId = Object.entries(template.findResources('AWS::S3::Bucket')).find(
    ([, bucket]) => bucket.Properties.BucketName === 'steamx-test-media',
  )?.[0];
  expect(mediaBucketId).toBeDefined();
  expect(byAction.get('s3:DeleteObject,s3:PutObject')?.Resource).toEqual({
    'Fn::Join': ['', [{ 'Fn::GetAtt': [mediaBucketId, 'Arn'] }, '/spa/*']],
  });

  const listAction = byAction.get('s3:ListBucket');
  expect(listAction?.Resource).toEqual({ 'Fn::GetAtt': [mediaBucketId, 'Arn'] });
  expect(listAction?.Condition).toEqual({
    StringLike: { 's3:prefix': 'spa/*' },
  });

  expect(byAction.get('cloudfront:CreateInvalidation')?.Resource).toEqual(distributionArn);
  expect(byAction.get('cloudformation:DescribeStacks')?.Resource).toEqual(foundationStackArn);

  const serializedPolicy = JSON.stringify(policyDocument);
  expect(serializedPolicy).not.toContain('"Resource":"*"');
  expect(serializedPolicy).not.toContain('assets/');
  expect(serializedPolicy).not.toContain('steamx-test-uploads');
  expect(serializedPolicy).not.toContain('s3:GetObject');
}

describe('Deploy roles', () => {
  it('shares the imported account OIDC provider and keeps frontend permissions restricted', () => {
    const template = createRoleStack();
    template.resourceCountIs('Custom::AWSCDKOpenIdConnectProvider', 0);
    template.resourceCountIs('AWS::IAM::OIDCProvider', 0);

    const roles = Object.values(template.findResources('AWS::IAM::Role'));
    const role = roles.find(
      (candidate) => candidate.Properties.RoleName === 'steamx-staging-frontend-deploy',
    );
    expect(role).toBeDefined();
    expect(role?.Properties.MaxSessionDuration).toBe(3600);
    expect(role?.Properties.ManagedPolicyArns).toBeUndefined();
    expect(role?.Properties.AssumeRolePolicyDocument).toMatchObject({
      Statement: [
        {
          Effect: 'Allow',
          Action: 'sts:AssumeRoleWithWebIdentity',
          Principal: { Federated: providerArn },
          Condition: {
            StringEquals: {
              'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
              'token.actions.githubusercontent.com:sub':
                'repo:vanshugalhotra@48551590/SteamX-LMS@1402998217:environment:staging',
            },
          },
        },
      ],
    });
    expect(role?.Properties.ManagedPolicyArns).toBeUndefined();
    expectDeployPolicy(template);
  });

  it('creates a backend role with exact trust and only the required scoped permissions', () => {
    const template = createRoleStack();
    const roles = Object.values(template.findResources('AWS::IAM::Role'));
    const role = roles.find(
      (candidate) => candidate.Properties.RoleName === 'steamx-staging-backend-deploy',
    );
    expect(role).toBeDefined();
    expect(role?.Properties.MaxSessionDuration).toBe(3600);
    expect(role?.Properties.AssumeRolePolicyDocument).toEqual({
      Statement: [
        {
          Effect: 'Allow',
          Action: 'sts:AssumeRoleWithWebIdentity',
          Principal: { Federated: providerArn },
          Condition: {
            StringEquals: {
              'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
              'token.actions.githubusercontent.com:sub':
                'repo:vanshugalhotra@48551590/SteamX-LMS@1402998217:environment:staging',
            },
          },
        },
      ],
      Version: '2012-10-17',
    });

    const roleLogicalId = Object.entries(template.findResources('AWS::IAM::Role')).find(
      ([, candidate]) => candidate.Properties.RoleName === 'steamx-staging-backend-deploy',
    )?.[0];
    expect(roleLogicalId).toBeDefined();
    if (!roleLogicalId) {
      throw new Error('Expected the fixed-name backend deploy role.');
    }
    const policies = Object.values(template.findResources('AWS::IAM::Policy')).filter((policy) =>
      JSON.stringify(policy.Properties.Roles).includes(roleLogicalId),
    );
    expect(policies).toHaveLength(1);
    const policyDocument = getObject(policies[0]?.Properties.PolicyDocument);
    const statements = policyDocument.Statement;
    expect(Array.isArray(statements)).toBe(true);
    if (!Array.isArray(statements)) {
      throw new Error('Expected the backend inline policy to contain statements.');
    }
    expect(statements).toHaveLength(6);

    const byAction = new Map(
      statements.map((statement) => {
        const actionNames = getStringList(getObject(statement).Action).sort();
        return [actionNames.join(','), getObject(statement)];
      }),
    );
    expect([...byAction.keys()].sort()).toEqual(
      [
        'cloudformation:DescribeStacks',
        'ecr:GetAuthorizationToken',
        'ecr:BatchCheckLayerAvailability,ecr:BatchGetImage,ecr:CompleteLayerUpload,ecr:DescribeImages,ecr:InitiateLayerUpload,ecr:PutImage,ecr:UploadLayerPart',
        'ecs:DescribeServices,ecs:UpdateService',
        'ecs:DescribeTaskDefinition,ecs:RegisterTaskDefinition',
        'iam:PassRole',
      ].sort(),
    );
    expect(byAction.get('ecr:GetAuthorizationToken')?.Resource).toBe('*');
    expect(byAction.get('ecs:DescribeTaskDefinition,ecs:RegisterTaskDefinition')?.Resource).toBe(
      '*',
    );
    expect(
      getResourceList(
        byAction.get(
          'ecr:BatchCheckLayerAvailability,ecr:BatchGetImage,ecr:CompleteLayerUpload,ecr:DescribeImages,ecr:InitiateLayerUpload,ecr:PutImage,ecr:UploadLayerPart',
        )?.Resource,
      ),
    ).toEqual([`arn:aws:ecr:ap-south-1:${account}:repository/steamx-staging-api`]);
    expect(
      getResourceList(byAction.get('ecs:DescribeServices,ecs:UpdateService')?.Resource),
    ).toEqual([`arn:aws:ecs:ap-south-1:${account}:service/steamx-staging/api`]);
    expect(getResourceList(byAction.get('iam:PassRole')?.Resource)).toEqual([
      `arn:aws:iam::${account}:role/SteamxStagingApp*`,
    ]);
    expect(byAction.get('iam:PassRole')?.Condition).toEqual({
      StringEquals: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' },
    });
    expect(getResourceList(byAction.get('cloudformation:DescribeStacks')?.Resource)).toEqual([
      `arn:aws:cloudformation:ap-south-1:${account}:stack/SteamxStagingFoundation/*`,
      `arn:aws:cloudformation:ap-south-1:${account}:stack/SteamxStagingApp/*`,
    ]);
    expect(byAction.get('ecs:DescribeServices,ecs:UpdateService')?.Condition).toBeUndefined();
    expect(
      byAction.get('ecs:DescribeTaskDefinition,ecs:RegisterTaskDefinition')?.Condition,
    ).toBeUndefined();

    const wildcardResources = statements.flatMap((statement) => {
      const resource = getObject(statement).Resource;
      return resource === '*' ? [getObject(statement).Action] : [];
    });
    expect(wildcardResources).toHaveLength(2);
    expect(
      wildcardResources.map((action) => getStringList(action).sort().join(',')).sort(),
    ).toEqual(
      ['ecr:GetAuthorizationToken', 'ecs:DescribeTaskDefinition,ecs:RegisterTaskDefinition'].sort(),
    );
    for (const [actions, statement] of byAction) {
      if (actions !== 'iam:PassRole') {
        expect(statement.Condition).toBeUndefined();
      }
    }
    expect(JSON.stringify(policyDocument)).not.toContain('s3:');
    expect(JSON.stringify(policyDocument)).not.toContain('cloudfront:');
  });
});
