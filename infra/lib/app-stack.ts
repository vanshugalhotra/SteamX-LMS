import {
  CfnOutput,
  Stack,
  Tags,
  aws_certificatemanager as acm,
  aws_ec2 as ec2,
  aws_ecr as ecr,
  aws_iam as iam,
  aws_logs as logs,
  aws_route53 as route53,
  aws_s3 as s3,
  aws_secretsmanager as secretsmanager,
  aws_sns as sns,
} from 'aws-cdk-lib';
import type { StackProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { EnvConfig } from './environments/types.js';
import { ApiService } from './constructs/api-service.js';
import { ApiAlarms } from './constructs/monitoring.js';
import { OriginLoadBalancer } from './constructs/origin-load-balancer.js';
import { originHostname } from './naming.js';

export interface AppStackProps extends StackProps {
  vpc: ec2.IVpc;
  ecsSg: ec2.ISecurityGroup;
  albSg: ec2.ISecurityGroup;
  repository: ecr.IRepository;
  mediaBucket: s3.IBucket;
  mediaConvertRole: iam.IRole;
  mediaSigningPublicKeyId: string;
  uploadsBucket: s3.IBucket;
  hostedZone: route53.IHostedZone;
  originCertificate: acm.ICertificate;
  jwtSecret: secretsmanager.ISecret;
  originVerifySecret: secretsmanager.ISecret;
  databaseCredentialsSecret: secretsmanager.ISecret;
  alertTopic: sns.ITopic;
  apiLogGroup: logs.ILogGroup;
}

export class AppStack extends Stack {
  constructor(scope: Construct, id: string, config: EnvConfig, props: AppStackProps) {
    const {
      vpc,
      ecsSg,
      albSg,
      repository,
      mediaBucket,
      mediaConvertRole,
      mediaSigningPublicKeyId,
      uploadsBucket,
      hostedZone,
      originCertificate,
      jwtSecret,
      originVerifySecret,
      databaseCredentialsSecret,
      alertTopic,
      apiLogGroup,
      ...stackProps
    } = props;
    super(scope, id, stackProps);

    Tags.of(this).add('project', 'steamx');
    Tags.of(this).add('environment', config.envName);

    const api = new ApiService(this, 'Api', {
      config,
      vpc,
      ecsSecurityGroup: ecsSg,
      repository,
      mediaBucket,
      mediaConvertRole,
      mediaSigningPublicKeyId,
      uploadsBucket,
      jwtSecret,
      databaseCredentialsSecret,
      mediaSigningPrivateKeySecret: secretsmanager.Secret.fromSecretNameV2(
        this,
        'MediaSigningPrivateKeySecret',
        config.mediaSigningPrivateKeySecretName,
      ),
      logGroup: apiLogGroup,
    });
    const origin = new OriginLoadBalancer(this, 'Origin', {
      vpc,
      securityGroup: albSg,
      ecsSecurityGroup: ecsSg,
      service: api.service,
      hostedZone,
      certificate: originCertificate,
      originVerifySecret,
    });

    new ApiAlarms(this, 'Alarms', {
      config,
      loadBalancer: origin.loadBalancer,
      targetGroup: origin.targetGroup,
      logGroup: apiLogGroup,
      topic: alertTopic,
    });

    new CfnOutput(this, 'ApiLoadBalancerDnsName', {
      value: origin.loadBalancer.loadBalancerDnsName,
    });
    new CfnOutput(this, 'ApiOriginUrl', { value: `https://${originHostname(config.domainName)}` });
    new CfnOutput(this, 'ApiClusterName', { value: api.cluster.clusterName });
    new CfnOutput(this, 'ApiServiceName', { value: api.service.serviceName });
    new CfnOutput(this, 'ApiLogGroupName', { value: apiLogGroup.logGroupName });
  }
}
