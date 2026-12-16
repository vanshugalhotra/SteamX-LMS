import { CreateJobCommand, MediaConvertClient } from '@aws-sdk/client-mediaconvert';
import { ConfigService } from '@nestjs/config';
import { AssetFileStatus, AssetType } from '../../generated/prisma/client.js';
import type { AssetFile } from '../../generated/prisma/client.js';
import { validateEnv } from '../../config/env.schema.js';
import type { Env } from '../../config/env.schema.js';
import { AssetProcessorRegistry } from './asset-processor.registry.js';
import {
  isTemporaryMediaConvertError,
  MediaConvertVideoProcessor,
} from './mediaconvert-video-processor.js';
import { NoPlaybackAssetProcessor } from './no-playback-asset-processors.js';

const file: AssetFile = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  assetId: '550e8400-e29b-41d4-a716-446655440000',
  status: AssetFileStatus.UPLOADING,
  storageKey:
    'assets/550e8400-e29b-41d4-a716-446655440000/550e8400-e29b-41d4-a716-446655440001/original',
  originalFilename: 'source.bin',
  mimeType: 'video/mp4',
  sizeBytes: 1n,
  playbackKey: null,
  uploadId: null,
  processingJobId: null,
  lastError: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

function createConfig(): ConfigService<Env, true> {
  return new ConfigService<Env, true>(
    validateEnv({
      NODE_ENV: 'test',
      AUTH_JWT_SECRET: 'test-auth-secret-with-at-least-thirty-two-characters',
      DATABASE_URL: 'postgresql://localhost/steamx_test',
      AWS_REGION: 'ap-south-1',
      S3_MEDIA_BUCKET: 'media-test-bucket',
      S3_UPLOADS_BUCKET: 'uploads-test-bucket',
      MEDIACONVERT_ROLE_ARN: 'arn:aws:iam::000000000000:role/mediaconvert-test',
      MEDIA_BASE_URL: 'https://media.example.test',
      CLOUDFRONT_KEY_PAIR_ID: 'test-key-pair-id',
      CLOUDFRONT_PRIVATE_KEY: 'test-private-key',
    }),
  );
}

describe('asset processors', () => {
  it.each([AssetType.IMAGE, AssetType.PDF])('%s returns no playback key', async (type) => {
    const processor = new NoPlaybackAssetProcessor(type);
    await expect(processor.process(file)).resolves.toEqual({ playbackKey: null });
  });

  it('creates an idempotent regional MediaConvert job for the original object', async () => {
    const send = vi.fn(async (command: CreateJobCommand) => {
      expect(command.input).toMatchObject({
        ClientRequestToken: file.id,
        Role: 'arn:aws:iam::000000000000:role/mediaconvert-test',
        UserMetadata: { assetFileId: file.id },
        Settings: {
          Inputs: [
            {
              FileInput: `s3://media-test-bucket/${file.storageKey}`,
            },
          ],
        },
      });
      return { Job: { Id: 'mediaconvert-job-id' } };
    });
    const processor = new MediaConvertVideoProcessor(
      { send } as unknown as MediaConvertClient,
      createConfig(),
    );

    await expect(processor.process(file)).resolves.toEqual({ jobId: 'mediaconvert-job-id' });
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(CreateJobCommand);
  });

  it('indexes the image, PDF, and MediaConvert video processors by type', () => {
    const image = new NoPlaybackAssetProcessor(AssetType.IMAGE);
    const pdf = new NoPlaybackAssetProcessor(AssetType.PDF);
    const video = new MediaConvertVideoProcessor(
      { send: vi.fn() } as unknown as MediaConvertClient,
      createConfig(),
    );
    const registry = new AssetProcessorRegistry([image, pdf, video]);

    expect(registry.get(AssetType.IMAGE)).toBe(image);
    expect(registry.get(AssetType.PDF)).toBe(pdf);
    expect(registry.get(AssetType.VIDEO)).toBe(video);
  });
});

describe('isTemporaryMediaConvertError', () => {
  it.each([
    ['a client timeout', { name: 'TimeoutError' }],
    ['throttling', { name: 'TooManyRequestsException', $metadata: { httpStatusCode: 429 } }],
    ['an AWS-side fault', { name: 'InternalServerErrorException', $fault: 'server' }],
    ['a 503', { name: 'ServiceUnavailable', $metadata: { httpStatusCode: 503 } }],
    ['a dropped connection', { name: 'Error', code: 'ECONNRESET' }],
  ])('treats %s as temporary', (_label, error) => {
    expect(isTemporaryMediaConvertError(error)).toBe(true);
  });

  it.each([
    ['a bad request', { name: 'BadRequestException', $metadata: { httpStatusCode: 400 } }],
    ['a forbidden role', { name: 'ForbiddenException', $metadata: { httpStatusCode: 403 } }],
    ['a plain error', new Error('MediaConvert did not return a job ID.')],
    ['a non-object', 'boom'],
  ])('treats %s as final', (_label, error) => {
    expect(isTemporaryMediaConvertError(error)).toBe(false);
  });
});
