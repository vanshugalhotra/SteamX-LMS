import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import type { Prisma } from '../generated/prisma/client.js';
import type { PaginationResponseDto } from '../common/pagination/pagination-response.dto.js';
import { paginate } from '../common/pagination/paginate.js';
import { auditChanges } from '../audit/audit-changes.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import { isForeignKeyViolation } from '../common/errors/prisma-error.js';
import { normalizeUuid } from './asset-rules.js';
import type { UpdateAssetDto } from './dto/update-asset.dto.js';
import type { AssetListQueryDto } from './dto/asset-list-query.dto.js';
import type { AssetLibraryDetailDto, AssetListItemDto } from './dto/asset-library-response.dto.js';
import type { UpdateAssetStatusDto } from './dto/update-asset-status.dto.js';
import {
  toAssetDto,
  toAssetLibraryDetailDto,
  toAssetListItemDto,
  toAssetSummary,
} from './assets.mapper.js';
import { AssetsRepository } from './assets.repository.js';
import { AssetUsageRepository } from './asset-usage.repository.js';
import type { AssetSummary } from './assets.types.js';

/** Asset library reads, rename, archive and delete. Uploads live in AssetUploadsService. */
@Injectable()
export class AssetsService {
  constructor(
    private readonly assets: AssetsRepository,
    private readonly assetUsage: AssetUsageRepository,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AssetsService.name);
  }

  // ─────────────────────────────────────────
  // GET /assets — List library assets
  // ─────────────────────────────────────────

  /** Returns a page of ACTIVE assets by default, with optional type, file-state, and title filters. */
  async findLibraryItems(
    query: AssetListQueryDto,
  ): Promise<PaginationResponseDto<AssetListItemDto>> {
    const { items, total } = await this.assets.findLibraryItems(query);
    return paginate(items.map(toAssetListItemDto), query.page, query.limit, total);
  }

  /**
   * Returns summaries for referenced asset IDs without exposing storage keys or signed URLs.
   * When supplied, the caller's transaction is used for a consistent read.
   */
  async getSummaries(
    assetIds: string[],
    tx?: Prisma.TransactionClient,
  ): Promise<Map<string, AssetSummary>> {
    const records = await this.assets.findSummaries(assetIds, tx);
    return new Map(records.map((asset) => [asset.id, toAssetSummary(asset)]));
  }

  // ─────────────────────────────────────────
  // GET /assets/:id — Get a library asset
  // ─────────────────────────────────────────

  /**
   * Returns asset details, the current file attempt, and up to 50 distinct lesson usages.
   * A missing asset throws 404.
   */
  async findLibraryAsset(assetId: string): Promise<AssetLibraryDetailDto> {
    const asset = await this.assets.findLibraryAssetById(assetId);
    if (!asset) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    const { items, total } = await this.assetUsage.findByAssetId(assetId);
    return toAssetLibraryDetailDto(asset, {
      total,
      items: items.map((lesson) => ({
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        lessonStatus: lesson.status,
        moduleId: lesson.module.id,
        moduleTitle: lesson.module.title,
        courseId: lesson.courseId,
        courseTitle: lesson.module.course.title,
      })),
    });
  }

  // ─────────────────────────────────────────
  // PATCH /assets/:id — Rename an asset
  // ─────────────────────────────────────────

  /** Updates an asset title and returns its public DTO; a missing asset throws 404. */
  async update(actor: AuthContext, assetId: string, body: UpdateAssetDto) {
    const id = this.normalizeAssetId(assetId);
    const current = await this.assets.findAssetById(id);
    const asset = await this.assets.updateTitle(id, body.title);
    if (!current || !asset) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    this.logger.info(
      { actorId: actor.userId, assetId: asset.id, title: asset.title, type: asset.type },
      'Asset renamed',
    );
    await this.audit.record(actor, {
      action: 'asset.renamed',
      target: { id: asset.id, name: asset.title },
      schoolId: null,
      changes: auditChanges({ title: current.title }, { title: asset.title }),
    });
    return toAssetDto(asset);
  }

  // ─────────────────────────────────────────
  // PATCH /assets/:id/status — Archive or unarchive an asset
  // ─────────────────────────────────────────

  /** Changes ACTIVE/ARCHIVED status; a missing asset throws 404. */
  async updateStatus(actor: AuthContext, assetId: string, body: UpdateAssetStatusDto) {
    const id = this.normalizeAssetId(assetId);
    const result = await this.assets.updateStatus(id, body.status);
    if (!result) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    if (result.changed) {
      this.logger.info(
        {
          actorId: actor.userId,
          assetId: result.asset.id,
          oldStatus: result.oldStatus,
          newStatus: result.asset.status,
        },
        'Asset status changed',
      );
      await this.audit.record(actor, {
        action: 'asset.status_changed',
        target: { id: result.asset.id, name: result.asset.title },
        schoolId: null,
        changes: auditChanges({ status: result.oldStatus }, { status: result.asset.status }),
      });
    }
    // Lesson content saves reject new references to ARCHIVED assets.
    return toAssetDto(result.asset);
  }

  // ─────────────────────────────────────────
  // DELETE /assets/:id — Delete an unused asset
  // ─────────────────────────────────────────

  /**
   * Deletes an asset and its file records; object prefixes are queued by the database trigger.
   * Missing assets throw 404; lesson references or in-flight work throw 409.
   */
  async delete(actor: AuthContext, assetId: string): Promise<void> {
    const id = this.normalizeAssetId(assetId);
    try {
      const result = await this.assets.deleteAsset(id);
      if (result === null) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
      if (result === 'in_progress') {
        throw new ConflictException(API_ERROR.REPLACEMENT_IN_PROGRESS);
      }
      this.logger.info(
        {
          actorId: actor.userId,
          assetId: result.id,
          title: result.title,
          type: result.type,
          removedFileCount: result.removedFileCount,
        },
        'Asset deleted',
      );
      await this.audit.record(actor, {
        action: 'asset.deleted',
        target: { id: result.id, name: result.title },
        schoolId: null,
        details: { type: result.type },
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException({
          ...API_ERROR.RESOURCE_IN_USE,
          message: 'asset is used in lessons; remove it from them first',
        });
      }
      throw error;
    }
  }

  /** Normalizes a UUID or throws 404 so malformed IDs share the missing-resource response. */
  private normalizeAssetId(value: string): string {
    const id = normalizeUuid(value);
    if (!id) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return id;
  }
}
