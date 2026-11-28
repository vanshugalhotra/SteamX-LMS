import { App, Stack, aws_s3 as s3 } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it, vi } from 'vitest';
import { GitHubDeployRole } from '../lib/constructs/github-deploy-role.js';

const account = '123456789012';
const distributionArn = 'arn:aws:cloudfront::123456789012:distribution/EDFDVBD6EXAMPLE';
const foundationStackArn =
  'arn:aws:cloudformation:ap-south-1:123456789012:stack/SteamxStagingFoundation/12345678-1234-1234-1234-123456789012';
const providerArn = 'arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com';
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

function createRoleStack(githubOidcProviderArn?: string) {
  const app = new App();
  const stack = new Stack(app, 'RoleTestStack', {
    env: { account, region: 'ap-south-1' },
  });
  const mediaBucket = new s3.Bucket(stack, 'MediaBucket', {
    bucketName: 'steamx-test-media',
  });
  new GitHubDeployRole(stack, 'FrontendDeployRole', {
    envName: 'staging',
    githubRepo: 'vanshugalhotra/SteamX-LMS',
    githubOidcProviderArn,
    mediaBucket,
    distributionArn,
    foundationStackArn,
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

describe('GitHubDeployRole', () => {
  it('creates the staging provider and a fixed-name role with restricted trust and permissions', () => {
    const template = createRoleStack();
    template.hasResourceProperties('Custom::AWSCDKOpenIdConnectProvider', {
      Url: 'https://token.actions.githubusercontent.com',
      ClientIDList: ['sts.amazonaws.com'],
    });

    const roles = Object.values(template.findResources('AWS::IAM::Role'));
    const role = roles.find(
      (candidate) => candidate.Properties.RoleName === 'steamx-staging-frontend-deploy',
    );
    expect(role).toBeDefined();
    expect(role?.Properties.MaxSessionDuration).toBe(3600);
    expect(role?.Properties.AssumeRolePolicyDocument).toMatchObject({
      Statement: [
        {
          Effect: 'Allow',
          Action: 'sts:AssumeRoleWithWebIdentity',
          Condition: {
            StringEquals: {
              'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
              'token.actions.githubusercontent.com:sub':
                'repo:vanshugalhotra/SteamX-LMS:environment:staging',
            },
          },
        },
      ],
    });
    expect(role?.Properties.ManagedPolicyArns).toBeUndefined();
    expectDeployPolicy(template);
  });

  it('imports a configured OIDC provider instead of creating one', () => {
    const template = createRoleStack(providerArn);
    template.resourceCountIs('Custom::AWSCDKOpenIdConnectProvider', 0);
    template.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'steamx-staging-frontend-deploy',
      AssumeRolePolicyDocument: {
        Statement: [
          {
            Principal: { Federated: providerArn },
            Condition: {
              StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub':
                  'repo:vanshugalhotra/SteamX-LMS:environment:staging',
              },
            },
          },
        ],
      },
    });
  });
});
