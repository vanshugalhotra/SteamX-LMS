import { ArnFormat, Stack, aws_iam as iam } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { localDevUserName } from '../naming.js';
import type { PrivateBucket } from './private-bucket.js';

const MEDIA_OBJECT_PREFIX = 'assets/*';
const UPLOADS_OBJECT_PREFIX = 'submissions/*';

export class LocalDevAccess extends Construct {
  readonly user: iam.User;

  constructor(
    scope: Construct,
    id: string,
    envName: string,
    media: PrivateBucket,
    uploads: PrivateBucket,
    mediaConvertRole: iam.IRole,
  ) {
    super(scope, id);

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

    this.user = new iam.User(this, 'LocalDevUser', {
      userName: localDevUserName(envName),
    });

    this.user.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
        resources: [`${media.bucketArn}/${MEDIA_OBJECT_PREFIX}`],
      }),
    );
    this.user.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
        resources: [`${uploads.bucketArn}/${UPLOADS_OBJECT_PREFIX}`],
      }),
    );
    this.user.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [media.bucketArn],
        conditions: { StringLike: { 's3:prefix': [MEDIA_OBJECT_PREFIX] } },
      }),
    );
    this.user.addToPolicy(
      new iam.PolicyStatement({
        actions: ['s3:ListBucket'],
        resources: [uploads.bucketArn],
        conditions: { StringLike: { 's3:prefix': [UPLOADS_OBJECT_PREFIX] } },
      }),
    );
    this.user.addToPolicy(
      new iam.PolicyStatement({
        actions: ['mediaconvert:CreateJob'],
        resources: [defaultQueueArn],
      }),
    );
    this.user.addToPolicy(
      new iam.PolicyStatement({
        // CancelJob: the video poller cancels timed-out jobs before failing the file.
        actions: ['mediaconvert:GetJob', 'mediaconvert:CancelJob'],
        resources: [jobArn],
      }),
    );
    this.user.addToPolicy(
      new iam.PolicyStatement({
        actions: ['iam:PassRole'],
        resources: [mediaConvertRole.roleArn],
        conditions: { StringEquals: { 'iam:PassedToService': 'mediaconvert.amazonaws.com' } },
      }),
    );
  }
}
