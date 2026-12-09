import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { AssetType, UserType } from '../generated/prisma/client.js';
import type { AssetFile } from '../generated/prisma/client.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { validateEnv } from '../config/env.schema.js';
import type { Env } from '../config/env.schema.js';
import { InMemoryStorageService } from '../../test/support/in-memory-storage.service.js';
import type { AssetsRepository } from './assets.repository.js';
import { AssetAccessService } from './asset-access.service.js';
import type { MediaCookieSigner } from './media-cookie-signer.js';

const file: Pick<
  AssetFile,
  'id' | 'assetId' | 'storageKey' | 'playbackKey' | 'originalFilename' | 'mimeType'
> = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  assetId: '550e8400-e29b-41d4-a716-446655440000',
  storageKey: 'assets/550e8400-e29b-41d4-a716-446655440000/file/original',
  playbackKey: null,
  originalFilename: 'clean-name.pdf',
  mimeType: 'application/pdf',
};

function actor(userType: UserType): AuthContext {
  return {
    userId: '550e8400-e29b-41d4-a716-446655440010',
    steamxId: userType === UserType.PLATFORM_STAFF ? 'ADMIN001' : 'TEACHER001',
    name: 'Smoke User',
    roleKey: userType === UserType.PLATFORM_STAFF ? 'admin' : 'teacher',
    userType,
    schoolId: userType === UserType.PLATFORM_STAFF ? null : '550e8400-e29b-41d4-a716-446655440020',
    mustChangePassword: false,
  };
}

function createService(
  storage: InMemoryStorageService,
  signer: Pick<MediaCookieSigner, 'sign'> = { sign: vi.fn() },
  access: Env['assetAccess'] = { imageTtlSeconds: 600, pdfTtlSeconds: 1800 },
  repository: AssetsRepository = {} as AssetsRepository,
) {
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
      CLOUDFRONT_PRIVATE_KEY: 'test-private-key',
      ASSET_ACCESS_TTL_IMAGE_SECONDS: access.imageTtlSeconds,
      ASSET_ACCESS_TTL_PDF_SECONDS: access.pdfTtlSeconds,
    }),
  );
  const logger = { setContext: vi.fn(), debug: vi.fn() } as unknown as PinoLogger;
  return new AssetAccessService(repository, storage, config, signer as MediaCookieSigner, logger);
}

describe('AssetAccessService', () => {
  it.each([
    [AssetType.IMAGE, 'image/png', 601],
    [AssetType.PDF, 'application/pdf', 1801],
  ] as const)('uses configured storage URL TTL for %s', async (type, mimeType, ttl) => {
    const storage = new InMemoryStorageService();
    const service = createService(storage, undefined, {
      imageTtlSeconds: 601,
      pdfTtlSeconds: 1801,
    });
    const now = Date.now();

    const result = await service.issueForFile({ ...file, mimeType }, type);

    expect(result.response).toMatchObject({
      url: `memory://download/${file.storageKey}`,
      type,
      mimeType,
    });
    expect(result.cookies).toEqual([]);
    expect(result.response.expiresAt.getTime()).toBeGreaterThanOrEqual(now + ttl * 1_000);
    expect(result.response.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + ttl * 1_000);
    expect(storage.downloadRequests).toEqual([
      {
        key: file.storageKey,
        expiresInSeconds: ttl,
        contentType: mimeType,
        filename: 'clean-name.pdf',
      },
    ]);
  });

  it('returns a deployed HLS URL and signed cookies without requesting an S3 URL', async () => {
    const storage = new InMemoryStorageService();
    const sign = vi.fn().mockReturnValue({
      cookies: [{ name: 'CloudFront-Policy', value: 'signed', options: { path: '/media/' } }],
      expiresAt: new Date('2026-03-01T00:00:00.000Z'),
    });
    const service = createService(storage, { sign });
    const playbackKey = `assets/${file.assetId}/${file.id}/hls/index.m3u8`;

    const result = await service.issueForFile({ ...file, playbackKey }, AssetType.VIDEO);

    expect(result.response).toEqual({
      url: `https://media.example.test/media/${file.assetId}/${file.id}/hls/index.m3u8`,
      expiresAt: new Date('2026-03-01T00:00:00.000Z'),
      type: AssetType.VIDEO,
      mimeType: 'application/vnd.apple.mpegurl',
    });
    expect(result.cookies).toHaveLength(1);
    expect(sign).toHaveBeenCalledWith(file.assetId, file.id);
    expect(storage.downloadRequests).toEqual([]);
  });

  it('rejects a READY video without an HLS index before signing cookies', async () => {
    const storage = new InMemoryStorageService();
    const sign = vi.fn();
    const service = createService(storage, { sign });

    await expect(service.issueForFile(file, AssetType.VIDEO)).rejects.toMatchObject({
      response: { code: 'VIDEO_PLAYBACK_UNAVAILABLE' },
      status: 409,
    });
    expect(sign).not.toHaveBeenCalled();
    expect(storage.downloadRequests).toEqual([]);
  });

  it('omits a null filename from the storage download request', async () => {
    const storage = new InMemoryStorageService();
    const service = createService(storage);

    await service.issueForFile({ ...file, originalFilename: null }, AssetType.PDF);

    expect(storage.downloadRequests.at(0)?.filename).toBeUndefined();
  });

  it('does not issue URLs for a non-READY author asset', async () => {
    const storage = new InMemoryStorageService();
    const findAssetForAccess = vi.fn().mockResolvedValue({
      id: file.assetId,
      type: AssetType.PDF,
      files: [],
    });
    const repository = { findAssetForAccess } as unknown as AssetsRepository;
    const service = createService(storage, undefined, undefined, repository);

    await expect(
      service.issueForAuthor(file.assetId, actor(UserType.PLATFORM_STAFF)),
    ).rejects.toMatchObject({
      response: { code: 'ASSET_NOT_READY' },
      status: 409,
    });
    expect(storage.downloadRequests).toEqual([]);
  });

  it.each([UserType.SCHOOL_STAFF, UserType.STUDENT])(
    'rejects %s before looking up or signing an asset',
    async (userType) => {
      const storage = new InMemoryStorageService();
      const findAssetForAccess = vi.fn();
      const repository = { findAssetForAccess } as unknown as AssetsRepository;
      const service = createService(storage, undefined, undefined, repository);

      await expect(service.issueForAuthor(file.assetId, actor(userType))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(findAssetForAccess).not.toHaveBeenCalled();
      expect(storage.downloadRequests).toEqual([]);
    },
  );
});
