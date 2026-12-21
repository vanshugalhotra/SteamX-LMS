import {
  CfnOutput,
  RemovalPolicy,
  Stack,
  Tags,
  aws_budgets as budgets,
  aws_certificatemanager as acm,
  aws_iam as iam,
  aws_logs as logs,
  aws_route53 as route53,
  aws_secretsmanager as secretsmanager,
} from 'aws-cdk-lib';
import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { ContainerRegistry } from './constructs/container-registry.js';
import { BackendDeployRole } from './constructs/backend-deploy-role.js';
import { Database } from './constructs/database.js';
import { FrontendDeployRole } from './constructs/frontend-deploy-role.js';
import { LocalDevAccess } from './constructs/local-dev-access.js';
import { AlertTopic, DatabaseAlarms } from './constructs/monitoring.js';
import { Network } from './constructs/network.js';
import { PrivateBucket } from './constructs/private-bucket.js';
import { WebDistribution } from './constructs/web-distribution.js';
import type { EnvConfig } from './environments/types.js';
import { LOCAL_DEV_CORS_ORIGINS } from './local-dev.js';
import { apiLogGroupName, originHostname } from './naming.js';

export interface FoundationStackProps extends StackProps {
  edgeCertificate: acm.ICertificate;
  edgeWebAclArn: string;
  localDev: boolean;
  alertEmails: string[];
}

/** Owns VPC, RDS, secrets, buckets, ECR, CloudFront, budget, alert topic — everything that survives App teardown. */
export class FoundationStack extends Stack {
  public readonly repository: ContainerRegistry;
  public readonly mediaBucket: PrivateBucket;
  public readonly uploadsBucket: PrivateBucket;
  public readonly hostedZone: route53.IHostedZone;
  public readonly originCertificate: acm.Certificate;
  public readonly jwtSecret: secretsmanager.Secret;
  public readonly originVerifySecret: secretsmanager.Secret;
  public readonly database: Database;
  public readonly network: Network;
  public readonly mediaConvertRole: iam.Role;
  public readonly mediaSigningPublicKeyId: string;
  public readonly alertTopic: AlertTopic;
  /** Lives here, not in App: a retained log group with a fixed name would block recreating App. */
  public readonly apiLogGroup: logs.LogGroup;

  constructor(scope: Construct, id: string, config: EnvConfig, props: FoundationStackProps) {
    const { edgeCertificate, edgeWebAclArn, localDev, alertEmails, ...stackProps } = props;
    super(scope, id, stackProps);

    Tags.of(this).add('project', 'steamx');
    Tags.of(this).add('environment', config.envName);

    this.network = new Network(this, 'Network');

    this.repository = new ContainerRegistry(
      this,
      'ApiRepository',
      config.envName,
      config.protectData,
    );
    this.hostedZone = route53.HostedZone.fromLookup(this, 'HostedZone', {
      domainName: config.domainName,
    });
    this.originCertificate = new acm.Certificate(this, 'OriginCertificate', {
      domainName: originHostname(config.domainName),
      validation: acm.CertificateValidation.fromDns(this.hostedZone),
    });

    const removalPolicy = config.protectData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;
    this.jwtSecret = new secretsmanager.Secret(this, 'JwtSecret', {
      generateSecretString: {
        passwordLength: 64,
        excludePunctuation: true,
      },
      removalPolicy,
    });
    this.originVerifySecret = new secretsmanager.Secret(this, 'OriginVerifySecret', {
      generateSecretString: {
        passwordLength: 40,
        excludePunctuation: true,
      },
      removalPolicy,
    });

    const corsOrigins = [config.appOrigin, ...(localDev ? LOCAL_DEV_CORS_ORIGINS : [])];
    this.mediaBucket = new PrivateBucket(this, 'Media', {
      corsOrigins,
      retainOnDelete: config.protectData,
    });
    this.mediaConvertRole = new iam.Role(this, 'MediaConvertRole', {
      assumedBy: new iam.ServicePrincipal('mediaconvert.amazonaws.com', {
        conditions: { StringEquals: { 'aws:SourceAccount': this.account } },
      }),
    });
    this.mediaConvertRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject'],
        resources: [this.mediaBucket.arnForObjects('assets/*')],
      }),
    );
    this.mediaConvertRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:PutObject'],
        resources: [this.mediaBucket.arnForObjects('assets/*/hls/*')],
      }),
    );
    this.uploadsBucket = new PrivateBucket(this, 'Uploads', {
      corsOrigins,
      retainOnDelete: config.protectData,
      expirePendingSubmissions: true,
    });

    this.apiLogGroup = new logs.LogGroup(this, 'ApiLogGroup', {
      logGroupName: apiLogGroupName(config.envName),
      retention: retentionDays(config),
      removalPolicy,
    });

    this.database = new Database(this, 'Database', {
      vpc: this.network.vpc,
      securityGroup: this.network.dbSg,
      instanceType: config.dbInstanceType,
      multiAz: config.dbMultiAz,
      backupRetentionDays: config.dbBackupRetentionDays,
      backupWindowUtc: config.dbBackupWindowUtc,
      finalSnapshotOnDelete: config.dbFinalSnapshotOnDelete,
      maxAllocatedStorageGb: config.dbMaxAllocatedStorageGb,
      retainOnDelete: config.protectData,
      logRetention: retentionDays(config),
    });

    if (localDev) {
      // Keep this construct path so CloudFormation updates the existing local-dev user in place.
      const localDevAccess = new LocalDevAccess(
        this,
        'DevStorage',
        config.envName,
        this.mediaBucket,
        this.uploadsBucket,
        this.mediaConvertRole,
      );
      new CfnOutput(this, 'LocalDevUserName', { value: localDevAccess.user.userName });
    }

    const webDistribution = new WebDistribution(this, 'WebDistribution', {
      appOrigin: config.appOrigin,
      domainName: config.domainName,
      hostedZone: this.hostedZone,
      mediaBucket: this.mediaBucket,
      certificate: edgeCertificate,
      originVerifySecret: this.originVerifySecret,
      mediaSigningPublicKeyPem: config.mediaSigningPublicKeyPem,
      webAclArn: edgeWebAclArn,
    });
    this.mediaSigningPublicKeyId = webDistribution.mediaSigningPublicKeyId;

    const githubOidcProvider = iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(
      this,
      'GitHubOidcProvider',
      `arn:aws:iam::${this.account}:oidc-provider/token.actions.githubusercontent.com`,
    );
    const frontendDeployRole = new FrontendDeployRole(this, 'FrontendDeployRole', {
      envName: config.envName,
      githubRepo: config.githubRepo,
      githubOwnerId: config.githubOwnerId,
      githubRepositoryId: config.githubRepositoryId,
      oidcProvider: githubOidcProvider,
      mediaBucket: this.mediaBucket,
      distributionArn: webDistribution.distributionArn,
      foundationStackArn: this.formatArn({
        service: 'cloudformation',
        resource: 'stack',
        resourceName: `${this.stackName}/*`,
      }),
    });
    const backendDeployRole = new BackendDeployRole(this, 'BackendDeployRole', {
      envName: config.envName,
      githubRepo: config.githubRepo,
      githubOwnerId: config.githubOwnerId,
      githubRepositoryId: config.githubRepositoryId,
      oidcProvider: githubOidcProvider,
      repositoryArn: this.repository.repositoryArn,
    });

    new CfnOutput(this, 'MediaBucketName', { value: this.mediaBucket.bucketName });
    new CfnOutput(this, 'MediaConvertRoleArn', { value: this.mediaConvertRole.roleArn });
    new CfnOutput(this, 'FrontendDeployRoleArn', { value: frontendDeployRole.roleArn });
    new CfnOutput(this, 'BackendDeployRoleArn', { value: backendDeployRole.roleArn });
    new CfnOutput(this, 'UploadsBucketName', { value: this.uploadsBucket.bucketName });
    new CfnOutput(this, 'ApiRepositoryName', { value: this.repository.repositoryName });
    new CfnOutput(this, 'ApiRepositoryUri', { value: this.repository.repositoryUri });
    new CfnOutput(this, 'OriginVerifySecretArn', {
      value: this.originVerifySecret.secretArn,
    });
    new CfnOutput(this, 'DatabaseEndpointAddress', {
      value: this.database.instance.dbInstanceEndpointAddress,
    });
    new CfnOutput(this, 'DatabaseCredentialsSecretArn', {
      value: this.database.secret.secretArn,
    });

    this.alertTopic = new AlertTopic(this, 'Alerts', {
      envName: config.envName,
      emails: alertEmails,
    });
    new DatabaseAlarms(this, 'DatabaseAlarms', {
      config,
      instance: this.database.instance,
      topic: this.alertTopic.topic,
    });

    // The topic, not the emails, is the subscriber: changing subscribers replaces the budget, and a
    // replacement with a fixed name fails. The name changed once (was steamx-<env>-budget) to move
    // the existing budget to this subscriber.
    const budgetSubscribers = [
      { subscriptionType: 'SNS', address: this.alertTopic.topic.topicArn },
    ];
    const budget = new budgets.CfnBudget(this, 'MonthlyBudget', {
      budget: {
        budgetName: `steamx-${config.envName}-monthly-budget`,
        budgetLimit: {
          amount: config.monthlyBudgetUsd,
          unit: 'USD',
        },
        timeUnit: 'MONTHLY',
        budgetType: 'COST',
      },
      notificationsWithSubscribers: [
        {
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 50,
            thresholdType: 'PERCENTAGE',
          },
          subscribers: budgetSubscribers,
        },
        {
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 80,
            thresholdType: 'PERCENTAGE',
          },
          subscribers: budgetSubscribers,
        },
        {
          notification: {
            notificationType: 'FORECASTED',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100,
            thresholdType: 'PERCENTAGE',
          },
          subscribers: budgetSubscribers,
        },
      ],
      resourceTags: [
        { key: 'project', value: 'steamx' },
        { key: 'environment', value: config.envName },
      ],
    });
    // Budgets checks it may publish when the budget is created, so the topic policy must exist first.
    budget.node.addDependency(this.alertTopic);
  }
}

export function retentionDays(config: EnvConfig): logs.RetentionDays {
  return config.cloudWatchRetentionDays === 90
    ? logs.RetentionDays.THREE_MONTHS
    : logs.RetentionDays.ONE_MONTH;
}
