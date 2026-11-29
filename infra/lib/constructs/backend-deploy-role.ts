import { ArnFormat, Duration, Stack, aws_iam as iam } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { githubEnvironmentSubject } from './github-oidc.js';
import { appStackName, ecsClusterName, foundationStackName } from '../naming.js';

export interface BackendDeployRoleProps {
  envName: string;
  githubRepo: string;
  githubOwnerId: string;
  githubRepositoryId: string;
  oidcProvider: iam.IOpenIdConnectProvider;
  repositoryArn: string;
}

export class BackendDeployRole extends iam.Role {
  constructor(scope: Construct, id: string, props: BackendDeployRoleProps) {
    const stack = Stack.of(scope);
    const foundationStack = foundationStackName(props.envName);
    const appStack = appStackName(props.envName);
    const stackArns = [foundationStack, appStack].map((name) =>
      stack.formatArn({
        service: 'cloudformation',
        resource: 'stack',
        resourceName: `${name}/*`,
      }),
    );
    const serviceArn = stack.formatArn({
      service: 'ecs',
      resource: 'service',
      resourceName: `${ecsClusterName(props.envName)}/api`,
    });
    const passRoleArn = stack.formatArn({
      service: 'iam',
      resource: 'role',
      resourceName: `${appStack}*`,
      arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
      region: '',
    });

    super(scope, id, {
      roleName: `steamx-${props.envName}-backend-deploy`,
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
        actions: ['ecr:GetAuthorizationToken'],
        resources: ['*'],
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: [
          'ecr:BatchGetImage',
          'ecr:BatchCheckLayerAvailability',
          'ecr:InitiateLayerUpload',
          'ecr:UploadLayerPart',
          'ecr:CompleteLayerUpload',
          'ecr:PutImage',
          'ecr:DescribeImages',
        ],
        resources: [props.repositoryArn],
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        // ECS does not support resource-level permissions for these task-definition actions.
        actions: ['ecs:DescribeTaskDefinition', 'ecs:RegisterTaskDefinition'],
        resources: ['*'],
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['ecs:DescribeServices', 'ecs:UpdateService'],
        resources: [serviceArn],
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [passRoleArn],
        conditions: {
          StringEquals: {
            'iam:PassedToService': 'ecs-tasks.amazonaws.com',
          },
        },
      }),
    );
    this.addToPolicy(
      new iam.PolicyStatement({
        actions: ['cloudformation:DescribeStacks'],
        resources: stackArns,
      }),
    );
  }
}
