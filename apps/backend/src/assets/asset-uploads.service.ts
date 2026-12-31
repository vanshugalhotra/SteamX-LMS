/**
 * Upload lifecycle for asset files: signed PUT URLs, completion checks against storage, and processing hand-off.
 * Library reads and lifecycle changes live in AssetsService.
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';
import { AssetFileStatus } from '../generated/prisma/client.js';
import type { Asset } from '../generated/prisma/client.js';
import type { AssetFile } from '../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { ASSET_LIMITS_BYTES } from '../config/app-constants.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { StorageObjectNotFoundError, StorageService } from '../storage/storage.service.js';
import {
  AssetRuleError,
  buildOriginalKey,
  isSupportedAssetType,
  MIN_UPLOAD_BYTES,
  normalizeMimeType,
  normalizeStoredContentType,
  normalizeUuid,
  validateAssetUpload,
  verifyUploadHead,
  verifyUploadSignature,
} from './asset-rules.js';
import type { SupportedAssetType } from './asset-rules.js';
import type { CreateAssetDto } from './dto/create-asset.dto.js';
import type { CreateAssetFileDto } from './dto/create-asset-file.dto.js';
import type { AssetFileDto, CreateAssetResponseDto } from './dto/asset-response.dto.js';
import { toAssetFileDto, toCreateAssetResponse } from './assets.mapper.js';
import { AssetsRepository } from './assets.repository.js';
import type { AssetFileForCompletion } from './assets.types.js';
import { AssetProcessorRegistry } from './processing/asset-processor.registry.js';
import type { AssetProcessingResult } from './processing/asset-processor.js';

const UPLOAD_NOT_COMPLETE = {
  code: 'UPLOAD_NOT_COMPLETE',
  message: 'The uploaded file is not available yet. Retry completion after upload.',
};

@Injectable()
export class AssetUploadsService {
  constructor(
    private readonly assets: AssetsRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
    private readonly processors: AssetProcessorRegistry,
  ) {
    this.logger.setContext(AssetUploadsService.name);
  }

  // ─────────────────────────────────────────
  // POST /assets — Create an asset and upload file
  // ─────────────────────────────────────────

  /**
   * Creates the asset and UPLOADING file record, then returns a short-lived PUT URL.
   * Invalid type, MIME, or size throws 400; the caller must upload and complete the file separately.
   */
  async create(actor: AuthContext, body: CreateAssetDto): Promise<CreateAssetResponseDto> {
    const mimeType = normalizeMimeType(body.mimeType);
    const type = this.validateUpload(body.type, mimeType, body.sizeBytes);

    const assetId = randomUUID().toLowerCase();
    const fileId = randomUUID().toLowerCase();
    // Both IDs form the storage prefix; user-supplied filenames never become object keys.
    const storageKey = buildOriginalKey(assetId, fileId);
    const { asset, file } = await this.assets.createAssetWithFile({
      assetId,
      type,
      title: body.title,
      file: {
        id: fileId,
        assetId,
        storageKey,
        originalFilename: body.filename,
        mimeType,
        sizeBytes: body.sizeBytes,
      },
    });
    return this.createUploadResponse(actor, asset, file, mimeType, body.sizeBytes, 0);
  }

  // ─────────────────────────────────────────
  // POST /assets/:id/files — Replace or retry an asset file
  // ─────────────────────────────────────────

  /**
   * Starts a replacement attempt without changing the asset ID or current READY file.
   * Missing assets throw 404; an UPLOADED/PROCESSING attempt throws 409.
   */
  async replaceFile(
    actor: AuthContext,
    assetId: string,
    body: CreateAssetFileDto,
  ): Promise<CreateAssetResponseDto> {
    const normalizedAssetId = normalizeUuid(assetId);
    if (!normalizedAssetId) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    const existingAsset = await this.assets.findAssetById(normalizedAssetId);
    if (!existingAsset) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    const mimeType = normalizeMimeType(body.mimeType);
    this.validateUpload(existingAsset.type, mimeType, body.sizeBytes);

    const fileId = randomUUID().toLowerCase();
    const result = await this.assets.replaceAssetFile({
      id: fileId,
      assetId: normalizedAssetId,
      storageKey: buildOriginalKey(normalizedAssetId, fileId),
      originalFilename: body.filename,
      mimeType,
      sizeBytes: body.sizeBytes,
    });
    if (result.status === 'not_found') {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (result.status === 'in_progress') {
      throw new ConflictException(API_ERROR.REPLACEMENT_IN_PROGRESS);
    }
    return this.createUploadResponse(
      actor,
      result.asset,
      result.file,
      mimeType,
      body.sizeBytes,
      result.removedCount,
    );
  }

  // ─────────────────────────────────────────
  // GET /assets/:id/files/:fileId — Get file state
  // ─────────────────────────────────────────

  /** Returns public file state only when both IDs match; otherwise throws 404. */
  async findFile(assetId: string, fileId: string): Promise<AssetFileDto> {
    const normalizedAssetId = normalizeUuid(assetId);
    const normalizedFileId = normalizeUuid(fileId);
    if (!normalizedAssetId || !normalizedFileId) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    const file = await this.assets.findFileByAssetId(normalizedAssetId, normalizedFileId);
    if (!file) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toAssetFileDto(file);
  }

  // ─────────────────────────────────────────
  // POST /assets/:id/files/:fileId/complete — Verify and process upload
  // ─────────────────────────────────────────

  /**
   * Verifies S3 metadata and file signature, then advances the attempt to READY.
   * Missing IDs throw 404; an object not yet in storage throws 409; repeat completion returns current state.
   */
  async complete(actor: AuthContext, assetId: string, fileId: string): Promise<AssetFileDto> {
    const normalizedAssetId = normalizeUuid(assetId);
    const normalizedFileId = normalizeUuid(fileId);
    if (!normalizedAssetId || !normalizedFileId) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    const file = await this.assets.findFileForCompletion(normalizedAssetId, normalizedFileId);
    if (!file) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (file.status !== AssetFileStatus.UPLOADING) {
      return toAssetFileDto(file);
    }
    if (!isSupportedAssetType(file.asset.type)) {
      return this.failUpload(
        file.id,
        AssetFileStatus.UPLOADING,
        API_ERROR.ASSET_TYPE_NOT_SUPPORTED.code,
      );
    }

    const head = await this.storage.head(file.storageKey);
    if (!head) {
      this.logger.debug(
        { actorId: actor.userId, assetId: normalizedAssetId, fileId: normalizedFileId },
        'Asset upload has not reached storage yet',
      );
      throw new ConflictException(UPLOAD_NOT_COMPLETE);
    }

    const limits = ASSET_LIMITS_BYTES;
    const headFailure = verifyUploadHead({
      assetType: file.asset.type,
      declaredSizeBytes: Number(file.sizeBytes),
      declaredMimeType: file.mimeType ?? '',
      actualSizeBytes: head.sizeBytes,
      actualContentType: head.contentType,
      limits,
    });
    if (headFailure) {
      return this.failUpload(file.id, AssetFileStatus.UPLOADING, headFailure);
    }

    const bytes = await this.readUploadedBytes(file.storageKey);
    const signatureFailure = verifyUploadSignature(file.mimeType ?? '', bytes);
    if (signatureFailure) {
      return this.failUpload(file.id, AssetFileStatus.UPLOADING, signatureFailure);
    }

    const normalizedHeadMimeType = normalizeStoredContentType(head.contentType);
    const uploaded = await this.assets.transition(
      file.id,
      AssetFileStatus.UPLOADING,
      AssetFileStatus.UPLOADED,
      { sizeBytes: BigInt(head.sizeBytes), mimeType: normalizedHeadMimeType },
    );
    if (!uploaded) {
      return this.getCurrentFileState(file.id);
    }

    const processing = await this.assets.transition(
      file.id,
      AssetFileStatus.UPLOADED,
      AssetFileStatus.PROCESSING,
    );
    if (!processing) {
      return this.getCurrentFileState(file.id);
    }

    const processingFile = await this.assets.findFileForCompletion(normalizedAssetId, file.id);
    if (!processingFile) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    let result: AssetProcessingResult;
    try {
      const processor = this.processors.get(processingFile.asset.type);
      result = await processor.process(processingFile);
    } catch (error) {
      this.logger.error(
        {
          err: error,
          actorId: actor.userId,
          assetId: normalizedAssetId,
          fileId: file.id,
        },
        'Asset processing failed',
      );
      return this.failUpload(file.id, AssetFileStatus.PROCESSING, 'PROCESSING_FAILED');
    }

    if ('jobId' in result) {
      const saved = await this.assets.setProcessingJobId(file.id, result.jobId);
      if (!saved) {
        return this.getCurrentFileState(file.id);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          assetId: normalizedAssetId,
          fileId: file.id,
          jobId: result.jobId,
        },
        'Asset processing job submitted',
      );
      await this.recordUpload(actor, file, { recordedBeforeEncoding: true });
      return this.getCurrentFileState(file.id);
    }

    const readyFile = await this.assets.makeReady(file.id, {
      sizeBytes: head.sizeBytes,
      mimeType: normalizedHeadMimeType,
      playbackKey: result.playbackKey,
    });
    this.logger.info(
      { actorId: actor.userId, assetId: normalizedAssetId, fileId: file.id },
      'Asset file completed',
    );
    await this.recordUpload(actor, file);
    return toAssetFileDto(readyFile);
  }

  /**
   * Recorded once the file is accepted, so an abandoned or rejected upload leaves no entry.
   * A video is recorded before it is encoded, because the job that sees the result has no actor.
   * Its entry says so: encoding can still fail and leave the old file in use.
   */
  private async recordUpload(
    actor: AuthContext,
    file: AssetFileForCompletion,
    details: { recordedBeforeEncoding?: true } = {},
  ): Promise<void> {
    await this.audit.record(actor, {
      action: 'asset.file_uploaded',
      target: { id: file.assetId, name: file.asset.title },
      schoolId: null,
      changes: {
        // Always kept: a replacement can have the same filename.
        file: { old: file.asset.files[0]?.originalFilename ?? null, new: file.originalFilename },
      },
      details: { type: file.asset.type, ...details },
    });
  }

  /** Reads the signature bytes; an object removed after the HEAD check is still "not uploaded". */
  private async readUploadedBytes(storageKey: string): Promise<Buffer> {
    try {
      return await this.storage.readFirstBytes(storageKey, MIN_UPLOAD_BYTES);
    } catch (error) {
      if (error instanceof StorageObjectNotFoundError) {
        throw new ConflictException(UPLOAD_NOT_COMPLETE);
      }
      throw error;
    }
  }

  /** Marks the expected upload state as failed and returns the persisted file state. */
  private async failUpload(
    fileId: string,
    from: AssetFileStatus,
    errorCode: string,
  ): Promise<AssetFileDto> {
    await this.assets.transition(fileId, from, AssetFileStatus.FAILED, { lastError: errorCode });
    return this.getCurrentFileState(fileId);
  }

  /** Loads and maps the latest file state, throwing 404 if the attempt no longer exists. */
  private async getCurrentFileState(fileId: string): Promise<AssetFileDto> {
    const file = await this.assets.findFileById(fileId);
    if (!file) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toAssetFileDto(file);
  }

  /** Applies configured type, MIME, and size rules, translating known rule failures to HTTP 400. */
  private validateUpload(type: string, mimeType: string, sizeBytes: number): SupportedAssetType {
    try {
      return validateAssetUpload(type, mimeType, sizeBytes, ASSET_LIMITS_BYTES);
    } catch (error) {
      if (error instanceof AssetRuleError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }
  }

  /** Creates a signed upload URL, logs the attempt, and maps the upload response. */
  private async createUploadResponse(
    actor: AuthContext,
    asset: Asset,
    file: AssetFile,
    mimeType: string,
    sizeBytes: number,
    removedCount: number,
  ): Promise<CreateAssetResponseDto> {
    const upload = await this.storage.createUploadUrl({
      key: file.storageKey,
      contentType: mimeType,
      sizeBytes,
    });
    this.logger.info(
      {
        actorId: actor.userId,
        assetId: asset.id,
        fileId: file.id,
        type: asset.type,
        sizeBytes,
        removedCount,
      },
      'Asset file upload created',
    );
    return toCreateAssetResponse(asset, file, upload);
  }
}
