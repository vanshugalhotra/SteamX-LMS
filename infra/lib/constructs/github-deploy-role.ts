import { Duration, aws_iam as iam, aws_s3 as s3 } from 'aws-cdk-lib';
import type { Construct } from 'constructs';

export interface GitHubDeployRoleProps {
  envName: string;
  githubRepo: string;
  githubOidcProviderArn?: string;
  mediaBucket: s3.IBucket;
  distributionArn: string;
  foundationStackArn: string;
}

export class GitHubDeployRole extends iam.Role {
  constructor(scope: Construct, id: string, props: GitHubDeployRoleProps) {
    const provider = props.githubOidcProviderArn
      ? iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(
          scope,
          `${id}Provider`,
          props.githubOidcProviderArn,
        )
      : new iam.OpenIdConnectProvider(scope, `${id}Provider`, {
          url: 'https://token.actions.githubusercontent.com',
          clientIds: ['sts.amazonaws.com'],
        });

    super(scope, id, {
      roleName: `steamx-${props.envName}-frontend-deploy`,
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': `repo:${props.githubRepo}:environment:${props.envName}`,
        },
      }),
      maxSessionDuration: Duration.hours(1),
    });

    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:PutObject', 's3:DeleteObject'],
        resources: [`${props.mediaBucket.bucketArn}/spa/*`],
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [props.mediaBucket.bucketArn],
        conditions: {
          StringLike: {
            's3:prefix': 'spa/*',
          },
        },
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudfront:CreateInvalidation'],
        resources: [props.distributionArn],
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudformation:DescribeStacks'],
        resources: [props.foundationStackArn],
      }),
    );
  }
}
