import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  Aws,
  CfnOutput,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_iam as iam,
  aws_route53 as route53,
  aws_route53_targets as route53Targets,
  aws_s3 as s3,
  aws_secretsmanager as secretsmanager,
} from 'aws-cdk-lib';
import type { aws_certificatemanager as acm } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { MAINTENANCE_STORE_OUTPUT, spaRewriteSource } from '../maintenance.js';
import { originHostname, recordNameInZone } from '../naming.js';

export interface WebDistributionProps {
  appOrigin: string;
  domainName: string;
  hostedZone: route53.IHostedZone;
  mediaBucket: s3.IBucket;
  certificate: acm.ICertificate;
  originVerifySecret: secretsmanager.ISecret;
  mediaSigningPublicKeyPem: string;
  webAclArn: string;
}

class OacS3Origin extends cloudfront.OriginBase {
  constructor(
    bucket: s3.IBucket,
    originAccessControl: cloudfront.IOriginAccessControl,
    originPath: string,
  ) {
    super(bucket.bucketRegionalDomainName, {
      originAccessControlId: originAccessControl.originAccessControlId,
      originPath,
    });
  }

  protected override renderS3OriginConfig(): cloudfront.CfnDistribution.S3OriginConfigProperty {
    return { originAccessIdentity: '' };
  }
}

export class WebDistribution extends cloudfront.Distribution {
  public readonly mediaSigningPublicKeyId: string;

  constructor(scope: Construct, id: string, props: WebDistributionProps) {
    const hostname = new URL(props.appOrigin).hostname;
    const apiOrigin = new origins.HttpOrigin(originHostname(props.domainName), {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
      customHeaders: {
        // This emits a Secrets Manager dynamic reference, so the value is never in the template.
        'X-Origin-Verify': props.originVerifySecret.secretValue.unsafeUnwrap(),
      },
    });
    // Empty means maintenance is off. Only scripts/maintenance.ts writes to it, so a deploy never changes it.
    const maintenanceStore = new cloudfront.KeyValueStore(scope, 'MaintenanceStore', {
      comment: 'Maintenance flag, written by infra:maintenance',
    });
    const spaRewrite = new cloudfront.Function(scope, 'SpaRewrite', {
      code: cloudfront.FunctionCode.fromInline(spaRewriteSource()),
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      keyValueStore: maintenanceStore,
    });
    const apiMaintenance = new cloudfront.Function(scope, 'ApiMaintenance', {
      code: cloudfront.FunctionCode.fromFile({
        filePath: fileURLToPath(new URL('../edge/api-maintenance.js', import.meta.url)),
      }),
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      keyValueStore: maintenanceStore,
    });
    const mediaRewrite = new cloudfront.Function(scope, 'MediaRewrite', {
      code: cloudfront.FunctionCode.fromFile({
        filePath: fileURLToPath(new URL('../edge/media-rewrite.js', import.meta.url)),
      }),
      runtime: cloudfront.FunctionRuntime.JS_2_0,
    });
    const keyFingerprint = createHash('sha256')
      .update(props.mediaSigningPublicKeyPem.trim())
      .digest('hex')
      .slice(0, 12);
    const mediaSigningPublicKey = new cloudfront.PublicKey(
      scope,
      `MediaSigningPublicKey${keyFingerprint}`,
      {
        encodedKey: props.mediaSigningPublicKeyPem,
        comment: 'CloudFront media signing key',
      },
    );
    const mediaSigningKeyGroup = new cloudfront.KeyGroup(scope, 'MediaSigningKeyGroup', {
      items: [mediaSigningPublicKey],
      comment: 'Trusted key group for protected media',
    });
    const mediaOriginAccessControl = new cloudfront.S3OriginAccessControl(
      scope,
      'MediaOriginAccessControl',
    );

    super(scope, id, {
      domainNames: [hostname],
      certificate: props.certificate,
      webAclId: props.webAclArn,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultBehavior: {
        origin: new OacS3Origin(props.mediaBucket, mediaOriginAccessControl, '/spa'),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        functionAssociations: [
          {
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
            function: spaRewrite,
          },
        ],
      },
      additionalBehaviors: {
        '/api/*': {
          origin: apiOrigin,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          functionAssociations: [
            {
              eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
              function: apiMaintenance,
            },
          ],
        },
        '/media/*': {
          origin: new OacS3Origin(props.mediaBucket, mediaOriginAccessControl, '/assets'),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          trustedKeyGroups: [mediaSigningKeyGroup],
          functionAssociations: [
            {
              eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
              function: mediaRewrite,
            },
          ],
        },
      },
    });

    this.mediaSigningPublicKeyId = mediaSigningPublicKey.publicKeyId;

    props.mediaBucket.addToResourcePolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject'],
        resources: [props.mediaBucket.arnForObjects('spa/*')],
        principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
        conditions: { StringEquals: { 'AWS:SourceArn': this.distributionArn } },
      }),
    );
    props.mediaBucket.addToResourcePolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject'],
        resources: [props.mediaBucket.arnForObjects('assets/*')],
        principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
        conditions: { StringEquals: { 'AWS:SourceArn': this.distributionArn } },
      }),
    );

    new route53.ARecord(scope, 'AppAlias', {
      zone: props.hostedZone,
      recordName: recordNameInZone(hostname, props.domainName),
      target: route53.RecordTarget.fromAlias(new route53Targets.CloudFrontTarget(this)),
    });

    new CfnOutput(scope, 'DistributionId', { value: this.distributionId });
    new CfnOutput(scope, 'DistributionDomainName', { value: this.distributionDomainName });
    new CfnOutput(scope, 'MediaSigningPublicKeyId', {
      value: this.mediaSigningPublicKeyId,
    });
    new CfnOutput(scope, MAINTENANCE_STORE_OUTPUT, { value: maintenanceStore.keyValueStoreArn });
    new CfnOutput(scope, 'AppUrl', { value: props.appOrigin });
  }
}
