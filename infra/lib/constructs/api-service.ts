import {
  ArnFormat,
  Duration,
  RemovalPolicy,
  Stack,
  aws_ec2 as ec2,
  aws_ecr as ecr,
  aws_ecs as ecs,
  aws_iam as iam,
  aws_logs as logs,
  aws_s3 as s3,
  aws_secretsmanager as secretsmanager,
} from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { API_PORT } from './network.js';
import type { EnvConfig } from '../environments/types.js';
import { apiLogGroupName, ecsClusterName } from '../naming.js';

export interface ApiServiceProps {
  config: EnvConfig;
  vpc: ec2.IVpc;
  ecsSecurityGroup: ec2.ISecurityGroup;
  repository: ecr.IRepository;
  mediaBucket: s3.IBucket;
  mediaConvertRole: iam.IRole;
  mediaSigningPublicKeyId: string;
  uploadsBucket: s3.IBucket;
  jwtSecret: secretsmanager.ISecret;
  databaseCredentialsSecret: secretsmanager.ISecret;
  mediaSigningPrivateKeySecret: secretsmanager.ISecret;
}

export class ApiService extends Construct {
  public readonly cluster: ecs.Cluster;
  public readonly service: ecs.FargateService;
  public readonly logGroup: logs.LogGroup;

  constructor(scope: Construct, id: string, props: ApiServiceProps) {
    super(scope, id);

    this.cluster = new ecs.Cluster(this, 'Cluster', {
      vpc: props.vpc,
      clusterName: ecsClusterName(props.config.envName),
      containerInsightsV2: ecs.ContainerInsights.DISABLED,
    });

    const executionRole = new iam.Role(this, 'ExecutionRole', {
      assumedBy: new iam.ServicePrincipal('ecs-tasks.amazonaws.com'),
      managedPolicies: [
        iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AmazonECSTaskExecutionRolePolicy'),
      ],
    });
    const taskDefinition = new ecs.FargateTaskDefinition(this, 'TaskDefinition', {
      family: `steamx-${props.config.envName}-api`,
      cpu: 512,
      memoryLimitMiB: 1024,
      executionRole,
      runtimePlatform: {
        cpuArchitecture: ecs.CpuArchitecture.ARM64,
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
      },
    });

    const stack = Stack.of(this);
    const defaultQueueArn = stack.formatArn({
      service: 'mediaconvert',
      resource: 'queues',
      resourceName: 'Default',
      arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
    });
    const jobArn = stack.formatArn({
      service: 'mediaconvert',
      resource: 'jobs',
      resourceName: '*',
      arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
    });

    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
        resources: [props.mediaBucket.arnForObjects('assets/*')],
      }),
    );
    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [props.mediaBucket.bucketArn],
        conditions: { StringLike: { 's3:prefix': 'assets/*' } },
      }),
    );
    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['mediaconvert:CreateJob'],
        resources: [defaultQueueArn],
      }),
    );
    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        // CancelJob: the video poller cancels timed-out jobs before failing the file.
        actions: ['mediaconvert:GetJob', 'mediaconvert:CancelJob'],
        resources: [jobArn],
      }),
    );
    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [props.mediaConvertRole.roleArn],
        conditions: { StringEquals: { 'iam:PassedToService': 'mediaconvert.amazonaws.com' } },
      }),
    );
    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject', 's3:PutObject', 's3:PutObjectTagging', 's3:DeleteObject'],
        resources: [props.uploadsBucket.arnForObjects('submissions/*')],
      }),
    );
    taskDefinition.addToTaskRolePolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [props.uploadsBucket.bucketArn],
        conditions: { StringLike: { 's3:prefix': 'submissions/*' } },
      }),
    );

    props.databaseCredentialsSecret.grantRead(executionRole);
    props.jwtSecret.grantRead(executionRole);

    const removalPolicy = props.config.protectData ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;
    this.logGroup = new logs.LogGroup(this, 'ApiLogGroup', {
      logGroupName: apiLogGroupName(props.config.envName),
      retention:
        props.config.cloudWatchRetentionDays === 90
          ? logs.RetentionDays.THREE_MONTHS
          : logs.RetentionDays.ONE_MONTH,
      removalPolicy,
    });
    const imageTag = resolveImageTag(this);
    const container = taskDefinition.addContainer('ApiContainer', {
      containerName: 'api',
      image: ecs.ContainerImage.fromEcrRepository(props.repository, imageTag),
      environment: {
        NODE_ENV: 'production',
        LOG_LEVEL: props.config.logLevel,
        SWAGGER_ENABLED: 'false',
        PORT: String(API_PORT),
        AWS_REGION: props.config.region,
        S3_MEDIA_BUCKET: props.mediaBucket.bucketName,
        S3_UPLOADS_BUCKET: props.uploadsBucket.bucketName,
        CORS_ORIGINS: props.config.appOrigin,
        MEDIACONVERT_ROLE_ARN: props.mediaConvertRole.roleArn,
        MEDIA_BASE_URL: props.config.appOrigin,
        CLOUDFRONT_KEY_PAIR_ID: props.mediaSigningPublicKeyId,
      },
      secrets: {
        DB_USERNAME: ecs.Secret.fromSecretsManager(props.databaseCredentialsSecret, 'username'),
        DB_PASSWORD: ecs.Secret.fromSecretsManager(props.databaseCredentialsSecret, 'password'),
        DB_HOST: ecs.Secret.fromSecretsManager(props.databaseCredentialsSecret, 'host'),
        DB_PORT: ecs.Secret.fromSecretsManager(props.databaseCredentialsSecret, 'port'),
        AUTH_JWT_SECRET: ecs.Secret.fromSecretsManager(props.jwtSecret),
        CLOUDFRONT_PRIVATE_KEY: ecs.Secret.fromSecretsManager(props.mediaSigningPrivateKeySecret),
      },
      logging: ecs.LogDrivers.awsLogs({
        logGroup: this.logGroup,
        streamPrefix: 'api',
      }),
      stopTimeout: Duration.seconds(30),
      healthCheck: {
        command: [
          'CMD-SHELL',
          `node -e "fetch('http://127.0.0.1:${API_PORT}/health/live').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"`,
        ],
        interval: Duration.seconds(30),
        timeout: Duration.seconds(5),
        startPeriod: Duration.seconds(120),
        retries: 3,
      },
    });
    container.addPortMappings({ containerPort: API_PORT });

    const scaling = props.config.apiScaling;
    this.service = new ecs.FargateService(this, 'Service', {
      cluster: this.cluster,
      taskDefinition,
      serviceName: 'api',
      desiredCount: scaling.minTasks,
      assignPublicIp: true,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroups: [props.ecsSecurityGroup],
      enableExecuteCommand: true,
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
      circuitBreaker: { rollback: true },
      healthCheckGracePeriod: Duration.seconds(120),
    });
    this.service
      .autoScaleTaskCount({
        minCapacity: scaling.minTasks,
        maxCapacity: scaling.maxTasks,
      })
      .scaleOnCpuUtilization('CpuScaling', {
        targetUtilizationPercent: scaling.cpuTargetPercent,
      });
  }
}

function resolveImageTag(scope: Construct): string {
  const imageTag: unknown = scope.node.tryGetContext('imageTag');
  if (imageTag === undefined) {
    return 'missing-image-tag';
  }
  if (typeof imageTag !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(imageTag)) {
    throw new Error('CDK context imageTag must match ^[A-Za-z0-9_.-]{1,128}$.');
  }
  return imageTag;
}
