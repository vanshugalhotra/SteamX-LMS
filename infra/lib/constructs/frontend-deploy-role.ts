import { Duration, aws_iam as iam, aws_s3 as s3 } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { githubEnvironmentSubject } from './github-oidc.js';

export interface FrontendDeployRoleProps {
  envName: string;
  githubRepo: string;
  githubOwnerId: string;
  githubRepositoryId: string;
  oidcProvider: iam.IOpenIdConnectProvider;
  mediaBucket: s3.IBucket;
  distributionArn: string;
  foundationStackArn: string;
}

export class FrontendDeployRole extends iam.Role {
  constructor(scope: Construct, id: string, props: FrontendDeployRoleProps) {
    super(scope, id, {
      roleName: `steamx-${props.envName}-frontend-deploy`,
      assumedBy: new iam.WebIdentityPrincipal(props.oidcProvider.openIdConnectProviderArn, {
        StringEquals: {
          'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
          'token.actions.githubusercontent.com:sub': githubEnvironmentSubject(
            props.githubRepo,
            props.githubOwnerId,
            props.githubRepositoryId,
            props.envName,
          ),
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
