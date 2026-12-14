import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { AssetType } from '../generated/prisma/client.js';
import type { AssetFile } from '../generated/prisma/client.js';
import type { Env } from '../config/env.schema.js';
import { assertPlatformStaff } from '../access/assert-platform-staff.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { StorageService } from '../storage/storage.service.js';
import type { AssetAccessResponseDto } from './dto/asset-access-response.dto.js';
import { AssetsRepository } from './assets.repository.js';
import { MediaCookieSigner } from './media-cookie-signer.js';
import type { SignedMediaCookie } from './media-cookie-signer.js';
import { ASSET_ACCESS_TTL_SECONDS } from '../config/app-constants.js';

type AssetFileForSigning = Pick<
  AssetFile,
  'id' | 'assetId' | 'storageKey' | 'playbackKey' | 'originalFilename' | 'mimeType'
>;

export interface AssetAccessResult {
  response: AssetAccessResponseDto;
  cookies: SignedMediaCookie[];
}

function ttlFor(type: AssetType): number {
  switch (type) {
    case AssetType.IMAGE:
      return ASSET_ACCESS_TTL_SECONDS.image;
    case AssetType.PDF:
      return ASSET_ACCESS_TTL_SECONDS.pdf;
    default:
      throw new Error(`Asset type "${type}" cannot be served.`);
  }
}

/** Enforces preview eligibility and delegates temporary download URL creation to storage. */
@Injectable()
export class AssetAccessService {
  constructor(
    private readonly assets: AssetsRepository,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Env, true>,
    private readonly mediaCookieSigner: MediaCookieSigner,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AssetAccessService.name);
  }

  /**
   * Issues a temporary URL for the newest READY file.
   * @throws ForbiddenException when the actor is not platform staff.
   * @throws NotFoundException when the asset is missing.
   * @throws ConflictException when the asset has no READY file.
   */
  async issueForAuthor(assetId: string, actor: AuthContext): Promise<AssetAccessResult> {
    assertPlatformStaff(actor);
    // This lookup filters files to READY and takes the newest one, excluding in-progress replacements.
    const asset = await this.assets.findAssetForAccess(assetId);
    if (!asset) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    const file = asset.files[0];
    if (!file) {
      throw new ConflictException(API_ERROR.ASSET_NOT_READY);
    }

    const access = await this.issueForFile(file, asset.type);
    this.logger.debug(
      { assetId, fileId: file.id, userId: actor.userId },
      'Issued author asset access URL',
    );
    return access;
  }

  /**
   * Signs the supplied file's playback object or original object using its configured type TTL.
   * This method trusts the caller to select an eligible file; it does not check file status.
   * @returns The temporary URL, expiry, asset type, and MIME type.
   * @throws Error when the file has no MIME type or its asset type cannot be served.
   */
  async issueForFile(
    file: AssetFileForSigning,
    assetType: AssetType,
    context?: { userId: string; deliveryId: string },
  ): Promise<AssetAccessResult> {
    if (!file.mimeType) {
      throw new Error('READY asset file is missing its MIME type.');
    }
    if (assetType === AssetType.VIDEO) {
      if (!file.playbackKey?.endsWith('/hls/index.m3u8')) {
        throw new ConflictException(API_ERROR.VIDEO_PLAYBACK_UNAVAILABLE);
      }

      const { cookies, expiresAt } = this.mediaCookieSigner.sign(file.assetId, file.id);
      const mediaBaseUrl = this.config.get('mediaPlayback', { infer: true }).baseUrl;
      this.logger.debug(
        {
          assetId: file.assetId,
          ...(context ? { userId: context.userId, deliveryId: context.deliveryId } : {}),
        },
        'Signed asset access cookie issued',
      );
      return {
        response: {
          url: `${mediaBaseUrl}/media/${file.assetId}/${file.id}/hls/index.m3u8`,
          expiresAt,
          type: assetType,
          mimeType: 'application/vnd.apple.mpegurl',
        },
        cookies,
      };
    }

    const key = file.playbackKey ?? file.storageKey;
    const { url, expiresAt } = await this.storage.createDownloadUrl({
      key,
      expiresInSeconds: ttlFor(assetType),
      contentType: file.mimeType,
      filename: file.originalFilename ?? undefined,
    });
    this.logger.debug(
      {
        assetId: file.assetId,
        ...(context ? { userId: context.userId, deliveryId: context.deliveryId } : {}),
      },
      'Signed asset access URL issued',
    );
    return {
      response: { url, expiresAt, type: assetType, mimeType: file.mimeType },
      cookies: [],
    };
  }
}
