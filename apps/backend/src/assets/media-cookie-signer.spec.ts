import { generateKeyPairSync, verify as verifySignature } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { validateEnv } from '../config/env.schema.js';
import type { Env } from '../config/env.schema.js';
import { MediaCookieSigner } from './media-cookie-signer.js';

interface CookiePolicy {
  Statement: Array<{
    Resource: string;
    Condition: { DateLessThan: { 'AWS:EpochTime': number } };
  }>;
}

function decodeCloudFrontBase64(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '=').replace(/~/g, '/'), 'base64');
}

describe('MediaCookieSigner', () => {
  it('signs the verified viewer-path policy and returns scoped browser cookies', () => {
    const keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const privateKey = keyPair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const config = new ConfigService<Env, true>(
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
        CLOUDFRONT_PRIVATE_KEY: privateKey,
        MEDIA_COOKIE_TTL_SECONDS: '3600',
      }),
    );
    const signer = new MediaCookieSigner(config);
    const assetId = '550e8400-e29b-41d4-a716-446655440000';
    const fileId = '550e8400-e29b-41d4-a716-446655440001';
    const before = Math.floor(Date.now() / 1_000);

    const result = signer.sign(assetId, fileId);
    const policyCookie = result.cookies.find(({ name }) => name === 'CloudFront-Policy');
    const signatureCookie = result.cookies.find(({ name }) => name === 'CloudFront-Signature');
    const keyPairCookie = result.cookies.find(({ name }) => name === 'CloudFront-Key-Pair-Id');
    expect(result.cookies.map(({ name }) => name)).toEqual([
      'CloudFront-Policy',
      'CloudFront-Signature',
      'CloudFront-Key-Pair-Id',
    ]);
    expect(result.cookies.map(({ options }) => options)).toEqual(
      result.cookies.map(() => ({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: `/media/${assetId}/${fileId}/hls/`,
      })),
    );
    expect(result.expiresAt.getTime()).toBe((before + 3600) * 1_000);
    expect(policyCookie).toBeDefined();
    expect(signatureCookie).toBeDefined();
    expect(keyPairCookie?.value).toBe('test-key-pair-id');

    const policyJson = decodeCloudFrontBase64(policyCookie!.value).toString('utf8');
    const policy = JSON.parse(policyJson) as CookiePolicy;
    const statement = policy.Statement[0];
    expect(statement?.Resource).toBe(`https://media.example.test/media/${assetId}/${fileId}/hls/*`);
    expect(statement?.Condition.DateLessThan['AWS:EpochTime']).toBe(before + 3600);
    expect(
      verifySignature(
        'RSA-SHA1',
        Buffer.from(policyJson),
        keyPair.publicKey,
        decodeCloudFrontBase64(signatureCookie!.value),
      ),
    ).toBe(true);
  });
});
