import { App, aws_certificatemanager as acm } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it, vi } from 'vitest';
import { AppStack } from '../lib/app-stack.js';
import { FoundationStack } from '../lib/foundation-stack.js';
import { ERROR_LOG_FILTER_PATTERN, errorLogsLink } from '../lib/constructs/monitoring.js';
import { API_PORT } from '../lib/constructs/network.js';
import { stagingConfig } from '../lib/environments/staging.js';
import type { EnvConfig } from '../lib/environments/types.js';

vi.setConfig({ testTimeout: 30000 });

const testAccount = '123456789012';

function createTemplates(imageTag?: string, overrides: Partial<EnvConfig> = {}) {
  const account = testAccount;
  const app = new App({
    context: {
      'hosted-zone:account=123456789012:domainName=version26.in:region=ap-south-1': {
        Id: 'Z1234567890',
        Name: 'version26.in',
      },
      ...(imageTag === undefined ? {} : { imageTag }),
    },
  });
  const config = { ...stagingConfig, account, ...overrides };
  const env = { account, region: config.region };
  const edgeCertificate = acm.Certificate.fromCertificateArn(
    app,
    'EdgeCertificate',
    `arn:aws:acm:us-east-1:${account}:certificate/12345678-1234-1234-1234-123456789012`,
  );
  const foundation = new FoundationStack(app, 'SteamxStagingFoundation', config, {
    stackName: 'SteamxStagingFoundation',
    env,
    edgeCertificate,
    edgeWebAclArn: `arn:aws:wafv2:us-east-1:${account}:global/webacl/steamx-staging-edge-protection/12345678-1234-1234-1234-123456789012`,
    localDev: false,
    alertEmails: ['oncall@example.com'],
    crossRegionReferences: true,
  });
  const appStack = new AppStack(app, 'SteamxStagingApp', config, {
    stackName: 'SteamxStagingApp',
    env,
    vpc: foundation.network.vpc,
    ecsSg: foundation.network.ecsSg,
    albSg: foundation.network.albSg,
    repository: foundation.repository,
    mediaBucket: foundation.mediaBucket,
    mediaConvertRole: foundation.mediaConvertRole,
    mediaSigningPublicKeyId: foundation.mediaSigningPublicKeyId,
    uploadsBucket: foundation.uploadsBucket,
    hostedZone: foundation.hostedZone,
    originCertificate: foundation.originCertificate,
    jwtSecret: foundation.jwtSecret,
    originVerifySecret: foundation.originVerifySecret,
    databaseCredentialsSecret: foundation.database.secret,
    alertTopic: foundation.alertTopic.topic,
    apiLogGroup: foundation.apiLogGroup,
  });
  return {
    foundationTemplate: Template.fromStack(foundation),
    appTemplate: Template.fromStack(appStack),
  };
}

function createAppTemplate(imageTag?: string): Template {
  return createTemplates(imageTag).appTemplate;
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

describe('AppStack', () => {
  it('creates an ARM64 Fargate API task with Secrets Manager values', () => {
    const template = createAppTemplate();
    const taskDefinitions = Object.values(template.findResources('AWS::ECS::TaskDefinition'));
    expect(taskDefinitions).toHaveLength(1);
    const taskDefinition = taskDefinitions[0];
    expect(taskDefinition?.Properties).toMatchObject({
      Cpu: '512',
      Memory: '1024',
      RuntimePlatform: {
        CpuArchitecture: 'ARM64',
        OperatingSystemFamily: 'LINUX',
      },
    });

    const container = taskDefinition?.Properties?.ContainerDefinitions[0];
    expect(container).toMatchObject({
      Name: 'api',
      StopTimeout: 30,
      PortMappings: [{ ContainerPort: API_PORT }],
      Environment: expect.arrayContaining([
        { Name: 'NODE_ENV', Value: 'production' },
        { Name: 'LOG_LEVEL', Value: stagingConfig.logLevel },
        { Name: 'SWAGGER_ENABLED', Value: 'false' },
        { Name: 'PORT', Value: String(API_PORT) },
        { Name: 'AWS_REGION', Value: stagingConfig.region },
        { Name: 'S3_MEDIA_BUCKET', Value: expect.anything() },
        { Name: 'S3_UPLOADS_BUCKET', Value: expect.anything() },
        { Name: 'CORS_ORIGINS', Value: stagingConfig.appOrigin },
        { Name: 'MEDIACONVERT_ROLE_ARN', Value: expect.anything() },
        { Name: 'MEDIA_BASE_URL', Value: stagingConfig.appOrigin },
        { Name: 'CLOUDFRONT_KEY_PAIR_ID', Value: expect.anything() },
      ]),
      Secrets: expect.arrayContaining([
        { Name: 'DB_USERNAME', ValueFrom: expect.anything() },
        { Name: 'DB_PASSWORD', ValueFrom: expect.anything() },
        { Name: 'DB_HOST', ValueFrom: expect.anything() },
        { Name: 'DB_PORT', ValueFrom: expect.anything() },
        { Name: 'AUTH_JWT_SECRET', ValueFrom: expect.anything() },
        { Name: 'CLOUDFRONT_PRIVATE_KEY', ValueFrom: expect.anything() },
      ]),
    });
    const environmentJson = JSON.stringify(container?.Environment);
    expect(environmentJson).not.toContain('DB_PASSWORD');
    expect(environmentJson).not.toContain('AUTH_JWT_SECRET');
    expect(environmentJson).not.toContain('CLOUDFRONT_PRIVATE_KEY');
    expect(JSON.stringify(container?.Secrets)).toContain(
      stagingConfig.mediaSigningPrivateKeySecretName,
    );
    expect(environmentJson).toContain('MediaConvertRole');
    expect(environmentJson).toContain('MediaSigningPublicKey');
    const executionRolePolicy = Object.values(template.findResources('AWS::IAM::Policy')).find(
      (policy) => {
        const policyJson = JSON.stringify(policy.Properties?.PolicyDocument);
        return (
          policyJson.includes(stagingConfig.mediaSigningPrivateKeySecretName) &&
          policyJson.includes('secretsmanager:GetSecretValue')
        );
      },
    );
    expect(executionRolePolicy).toBeDefined();
    expect(JSON.stringify(executionRolePolicy?.Properties.Roles)).toContain('ExecutionRole');
    expect(JSON.stringify(container?.Image)).toContain(':missing-image-tag');
  });

  it('configures the API service at its minimum capacity with CPU autoscaling', () => {
    const template = createAppTemplate();
    const services = Object.values(template.findResources('AWS::ECS::Service'));
    expect(services).toHaveLength(1);
    const service = services[0];
    expect(service?.Properties).toMatchObject({
      ServiceName: 'api',
      EnableExecuteCommand: true,
      DeploymentConfiguration: {
        MinimumHealthyPercent: 100,
        MaximumPercent: 200,
        DeploymentCircuitBreaker: { Enable: true, Rollback: true },
      },
      NetworkConfiguration: {
        AwsvpcConfiguration: { AssignPublicIp: 'ENABLED' },
      },
      DesiredCount: stagingConfig.apiScaling.minTasks,
    });

    const targets = Object.values(
      template.findResources('AWS::ApplicationAutoScaling::ScalableTarget'),
    ).filter((target) => target.Properties.ServiceNamespace === 'ecs');
    expect(targets).toHaveLength(1);
    expect(targets[0]?.Properties).toMatchObject({
      MinCapacity: stagingConfig.apiScaling.minTasks,
      MaxCapacity: stagingConfig.apiScaling.maxTasks,
      ScalableDimension: 'ecs:service:DesiredCount',
    });
    expect(stagingConfig.apiScaling).toEqual({
      minTasks: 1,
      maxTasks: 2,
      cpuTargetPercent: 60,
    });
    template.hasResourceProperties('AWS::ApplicationAutoScaling::ScalingPolicy', {
      PolicyType: 'TargetTrackingScaling',
      TargetTrackingScalingPolicyConfiguration: {
        PredefinedMetricSpecification: { PredefinedMetricType: 'ECSServiceAverageCPUUtilization' },
        TargetValue: stagingConfig.apiScaling.cpuTargetPercent,
      },
    });
  });

  it('sets health-check grace period to 120s to cover migration startup', () => {
    const template = createAppTemplate();
    const services = Object.values(template.findResources('AWS::ECS::Service'));
    expect(services).toHaveLength(1);
    expect(services[0]?.Properties.HealthCheckGracePeriodSeconds).toBe(120);
  });

  it('keeps the API log group in Foundation so App can be destroyed and recreated', () => {
    const { appTemplate, foundationTemplate } = createTemplates();
    appTemplate.resourceCountIs('AWS::Logs::LogGroup', 0);
    const apiLogGroups = Object.values(
      foundationTemplate.findResources('AWS::Logs::LogGroup', {
        Properties: { LogGroupName: '/steamx/staging/api' },
      }),
    );
    expect(apiLogGroups).toHaveLength(1);
    expect(apiLogGroups[0]).toMatchObject({
      DeletionPolicy: 'Delete',
      Properties: { RetentionInDays: 30 },
    });
  });

  it('creates an HTTPS-only ALB with a secret-header rule and health-checked target', () => {
    const template = createAppTemplate();
    const loadBalancers = Object.values(
      template.findResources('AWS::ElasticLoadBalancingV2::LoadBalancer'),
    );
    expect(loadBalancers).toHaveLength(1);
    expect(loadBalancers[0]?.Properties).toMatchObject({ Scheme: 'internet-facing' });

    const listeners = Object.values(
      template.findResources('AWS::ElasticLoadBalancingV2::Listener'),
    );
    expect(listeners).toHaveLength(1);
    expect(listeners[0]?.Properties).toMatchObject({
      Port: 443,
      Protocol: 'HTTPS',
      DefaultActions: [
        {
          Type: 'fixed-response',
          FixedResponseConfig: {
            StatusCode: '403',
            ContentType: 'text/plain',
            MessageBody: 'Forbidden',
          },
        },
      ],
    });

    const rules = Object.values(
      template.findResources('AWS::ElasticLoadBalancingV2::ListenerRule'),
    );
    expect(rules).toHaveLength(1);
    expect(rules[0]?.Properties).toMatchObject({
      Priority: 1,
      Conditions: [
        {
          Field: 'http-header',
          HttpHeaderConfig: {
            HttpHeaderName: 'X-Origin-Verify',
          },
        },
      ],
    });
    expect(JSON.stringify(rules[0]?.Properties?.Conditions)).toContain('resolve:secretsmanager');

    const targetGroups = Object.values(
      template.findResources('AWS::ElasticLoadBalancingV2::TargetGroup'),
    );
    expect(targetGroups).toHaveLength(1);
    expect(targetGroups[0]?.Properties).toMatchObject({
      Port: API_PORT,
      Protocol: 'HTTP',
      HealthCheckPath: '/health/live',
      HealthCheckIntervalSeconds: 15,
      HealthCheckTimeoutSeconds: 5,
      HealthyThresholdCount: 2,
      UnhealthyThresholdCount: 3,
      TargetGroupAttributes: expect.arrayContaining([
        { Key: 'deregistration_delay.timeout_seconds', Value: '30' },
      ]),
    });
  });

  it('creates an origin A alias and validates image tags', () => {
    const template = createAppTemplate();
    const records = Object.values(template.findResources('AWS::Route53::RecordSet'));
    expect(records).toHaveLength(1);
    expect(records[0]?.Properties).toMatchObject({
      Name: `origin.${stagingConfig.domainName}.`,
      Type: 'A',
    });
    expect(records[0]?.Properties).toHaveProperty('AliasTarget');
    expect(
      JSON.stringify(createAppTemplate('release-123').findResources('AWS::ECS::TaskDefinition')),
    ).toContain(':release-123');
    expect(() => createTemplates('bad:tag')).toThrow('imageTag');
  });

  it('creates the ALB->ECS ingress rule in the App stack', () => {
    const template = createAppTemplate();
    // Uses CfnSecurityGroupIngress directly so the rule lives in the App stack.
    const ingressRules = Object.values(template.findResources('AWS::EC2::SecurityGroupIngress'));
    const ecsIngress = ingressRules.filter((rule) => {
      const props = getProperties(rule);
      return props.FromPort === API_PORT && props.ToPort === API_PORT && props.IpProtocol === 'tcp';
    });
    expect(ecsIngress).toHaveLength(1);
  });

  it('limits the task role to the required bucket prefixes and ECS Exec permissions', () => {
    const template = createAppTemplate();
    const policies = Object.values(template.findResources('AWS::IAM::Policy'));
    const taskPolicy = policies.find((policy) =>
      JSON.stringify(policy.Properties?.PolicyDocument).includes(
        'ssmmessages:CreateControlChannel',
      ),
    );
    expect(taskPolicy).toBeDefined();
    const policyDocument = getProperties(taskPolicy).PolicyDocument;
    if (
      typeof policyDocument !== 'object' ||
      policyDocument === null ||
      !('Statement' in policyDocument)
    ) {
      throw new Error('Expected the task role policy to contain statements.');
    }
    const statements = policyDocument.Statement as Array<{
      Action: string | string[];
      Resource: unknown;
      Condition?: {
        StringLike?: Record<string, unknown>;
        StringEquals?: Record<string, unknown>;
      };
    }>;
    const actionsFor = (statement: (typeof statements)[number]): string[] =>
      Array.isArray(statement.Action) ? statement.Action : [statement.Action];
    const s3Statements = statements.filter((statement) =>
      actionsFor(statement).some((action) => action.startsWith('s3:')),
    );
    expect(s3Statements).toHaveLength(4);
    expect(s3Statements.every((statement) => JSON.stringify(statement.Resource) !== '"*"')).toBe(
      true,
    );

    const objectResourceJson = s3Statements
      .filter((statement) => actionsFor(statement).includes('s3:GetObject'))
      .map((statement) => JSON.stringify(statement.Resource));
    expect(objectResourceJson).toHaveLength(2);
    expect(objectResourceJson.some((resource) => resource.includes('assets/*'))).toBe(true);
    expect(objectResourceJson.some((resource) => resource.includes('submissions/*'))).toBe(true);
    const uploadsObjectStatement = s3Statements.find(
      (statement) =>
        actionsFor(statement).includes('s3:GetObject') &&
        JSON.stringify(statement.Resource).includes('submissions/*'),
    );
    expect(uploadsObjectStatement).toBeDefined();
    expect(actionsFor(uploadsObjectStatement!)).toContain('s3:PutObjectTagging');

    const listStatements = s3Statements.filter((statement) =>
      actionsFor(statement).includes('s3:ListBucket'),
    );
    expect(
      listStatements.map((statement) => statement.Condition?.StringLike?.['s3:prefix']),
    ).toEqual(['assets/*', 'submissions/*']);

    const ecsExecActions = new Set([
      'ssmmessages:CreateControlChannel',
      'ssmmessages:CreateDataChannel',
      'ssmmessages:OpenControlChannel',
      'ssmmessages:OpenDataChannel',
      'logs:DescribeLogGroups',
      'logs:CreateLogStream',
      'logs:DescribeLogStreams',
      'logs:PutLogEvents',
    ]);
    expect(
      statements
        .flatMap(actionsFor)
        .every(
          (action) =>
            action.startsWith('s3:') ||
            ecsExecActions.has(action) ||
            [
              'mediaconvert:CreateJob',
              'mediaconvert:GetJob',
              'mediaconvert:CancelJob',
              'iam:PassRole',
            ].includes(action),
        ),
    ).toBe(true);

    const mediaConvertStatements = statements.filter((statement) =>
      actionsFor(statement).some((action) =>
        ['mediaconvert:CreateJob', 'mediaconvert:GetJob', 'iam:PassRole'].includes(action),
      ),
    );
    expect(mediaConvertStatements).toHaveLength(3);
    const mediaConvertByAction = new Map(
      mediaConvertStatements.map((statement) => [actionsFor(statement)[0], statement]),
    );
    expect([...mediaConvertByAction.keys()].sort()).toEqual(
      ['iam:PassRole', 'mediaconvert:CreateJob', 'mediaconvert:GetJob'].sort(),
    );
    const createJob = mediaConvertByAction.get('mediaconvert:CreateJob');
    expect(JSON.stringify(createJob?.Resource)).toContain(
      `:mediaconvert:${stagingConfig.region}:${testAccount}:queues/Default`,
    );
    const getJob = mediaConvertByAction.get('mediaconvert:GetJob');
    expect(JSON.stringify(getJob?.Resource)).toContain(
      `:mediaconvert:${stagingConfig.region}:${testAccount}:jobs/*`,
    );
    // The video poller cancels timed-out jobs so their output cannot land after cleanup.
    expect([...actionsFor(getJob!)].sort()).toEqual(
      ['mediaconvert:CancelJob', 'mediaconvert:GetJob'].sort(),
    );
    const passRole = mediaConvertByAction.get('iam:PassRole');
    expect(JSON.stringify(passRole?.Resource)).toContain('MediaConvertRole');
    expect(passRole?.Condition).toEqual({
      StringEquals: { 'iam:PassedToService': 'mediaconvert.amazonaws.com' },
    });
    expect(
      mediaConvertStatements.every(
        (statement) => !JSON.stringify(statement.Resource).includes('"*"'),
      ),
    ).toBe(true);
  });
});

describe('AppStack alarms', () => {
  const importedTopic = [{ 'Fn::ImportValue': Match.stringLikeRegexp('AlertsTopic') }];

  it('counts error and fatal log lines from the API log group', () => {
    const template = createAppTemplate();
    template.resourceCountIs('AWS::Logs::MetricFilter', 1);
    template.hasResourceProperties('AWS::Logs::MetricFilter', {
      // The OBS-1 log contract: changing it silently breaks the error alarm.
      FilterPattern: '{ ($.level = "error") || ($.level = "fatal") }',
      LogGroupName: { 'Fn::ImportValue': Match.stringLikeRegexp('ApiLogGroup') },
      MetricTransformations: [
        { MetricNamespace: 'SteamX/staging', MetricName: 'ApiErrorLogLines', MetricValue: '1' },
      ],
    });
  });

  it('creates the API, load balancer, not-running and error-log alarms, each notifying the alert topic', () => {
    const template = createAppTemplate();
    const thresholds = stagingConfig.alarms;
    const expected = [
      {
        AlarmName: 'steamx-staging-api-5xx',
        Namespace: 'AWS/ApplicationELB',
        MetricName: 'HTTPCode_Target_5XX_Count',
        Statistic: 'Sum',
        Period: 300,
        Threshold: thresholds.api5xxPer5Min,
        ComparisonOperator: 'GreaterThanOrEqualToThreshold',
        TreatMissingData: 'notBreaching',
      },
      {
        AlarmName: 'steamx-staging-alb-5xx',
        Namespace: 'AWS/ApplicationELB',
        MetricName: 'HTTPCode_ELB_5XX_Count',
        Statistic: 'Sum',
        Period: 300,
        Threshold: thresholds.loadBalancer5xxPer5Min,
        ComparisonOperator: 'GreaterThanOrEqualToThreshold',
        TreatMissingData: 'notBreaching',
      },
      {
        // The listener's default 403: catches CloudFront and the ALB disagreeing on X-Origin-Verify.
        AlarmName: 'steamx-staging-alb-4xx',
        Namespace: 'AWS/ApplicationELB',
        MetricName: 'HTTPCode_ELB_4XX_Count',
        Statistic: 'Sum',
        Period: 300,
        Threshold: thresholds.loadBalancer4xxPer5Min,
        ComparisonOperator: 'GreaterThanOrEqualToThreshold',
        TreatMissingData: 'notBreaching',
      },
      {
        AlarmName: 'steamx-staging-api-not-running',
        Namespace: 'AWS/ApplicationELB',
        MetricName: 'HealthyHostCount',
        Statistic: 'Minimum',
        Period: 60,
        EvaluationPeriods: 5,
        Threshold: stagingConfig.apiScaling.minTasks,
        ComparisonOperator: 'LessThanThreshold',
        // A fully stopped service publishes nothing and must still alarm.
        TreatMissingData: 'breaching',
      },
      {
        AlarmName: 'steamx-staging-api-error-logs',
        Namespace: 'SteamX/staging',
        MetricName: 'ApiErrorLogLines',
        Statistic: 'Sum',
        Period: 300,
        Threshold: thresholds.appErrorLinesPer5Min,
        ComparisonOperator: 'GreaterThanOrEqualToThreshold',
        TreatMissingData: 'notBreaching',
      },
    ];

    template.resourceCountIs('AWS::CloudWatch::Alarm', expected.length);
    for (const alarm of expected) {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        ...alarm,
        AlarmDescription: Match.stringLikeRegexp('Runbook: docs/operations/runbooks/alarms.md#'),
        AlarmActions: importedTopic,
        OKActions: importedTopic,
      });
    }
  });

  // The alarm email is where an alert starts, so it must open the right logs in one click.
  it('links each API alarm email to the error lines of the API log group', () => {
    const link = errorLogsLink(stagingConfig);
    const [, fragment = ''] = link.split('#logsV2:log-groups/log-group/');
    const decode = (value: string) =>
      decodeURIComponent(decodeURIComponent(value.replaceAll('$', '%')));
    const [logGroup = '', rest = ''] = fragment.split('/log-events');
    const params = new URLSearchParams(decodeURIComponent(rest.replaceAll('$', '%')));

    expect(link).toMatch(
      /^https:\/\/ap-south-1\.console\.aws\.amazon\.com\/cloudwatch\/home\?region=ap-south-1#/,
    );
    expect(decode(logGroup)).toBe('/steamx/staging/api');
    expect(params.get('filterPattern')).toBe(ERROR_LOG_FILTER_PATTERN);
    expect(params.get('start')).toBe('-10800000');
    // Mail clients end a clickable link at spaces, quotes or brackets.
    expect(link).not.toMatch(/[\s"'()<>{}]/);

    const descriptions = Object.values(
      createAppTemplate().findResources('AWS::CloudWatch::Alarm'),
    ).map((resource) => String(getProperties(resource).AlarmDescription));
    expect(descriptions).toHaveLength(5);
    for (const description of descriptions) {
      expect(description.endsWith(` Error logs: ${link}`)).toBe(true);
    }
  });

  it('takes alarm thresholds from the environment config', () => {
    const alarms = {
      api5xxPer5Min: 11,
      loadBalancer5xxPer5Min: 13,
      loadBalancer4xxPer5Min: 17,
      appErrorLinesPer5Min: 7,
      dbCpuPercent: 91,
      dbFreeStorageGb: 3,
      dbConnections: 42,
    };
    const { appTemplate, foundationTemplate } = createTemplates(undefined, {
      alarms,
      apiScaling: { ...stagingConfig.apiScaling, minTasks: 2 },
    });
    const thresholdOf = (template: Template, name: string) =>
      Object.values(
        template.findResources('AWS::CloudWatch::Alarm', {
          Properties: { AlarmName: name },
        }),
      ).map((resource) => getProperties(resource).Threshold);

    expect(thresholdOf(appTemplate, 'steamx-staging-api-5xx')).toEqual([11]);
    expect(thresholdOf(appTemplate, 'steamx-staging-api-error-logs')).toEqual([7]);
    expect(thresholdOf(appTemplate, 'steamx-staging-alb-5xx')).toEqual([13]);
    expect(thresholdOf(appTemplate, 'steamx-staging-alb-4xx')).toEqual([17]);
    expect(thresholdOf(appTemplate, 'steamx-staging-api-not-running')).toEqual([2]);
    expect(thresholdOf(foundationTemplate, 'steamx-staging-db-cpu')).toEqual([91]);
    expect(thresholdOf(foundationTemplate, 'steamx-staging-db-free-storage')).toEqual([
      3 * 1024 ** 3,
    ]);
    expect(thresholdOf(foundationTemplate, 'steamx-staging-db-connections')).toEqual([42]);
  });
});
