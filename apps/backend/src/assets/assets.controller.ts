import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Patch,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator.js';
import { RequirePermission } from '../auth/decorators/require-permission.decorator.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { PERMISSION } from '../auth/permissions.js';
import { ApiProtectedController } from '../common/decorators/api-protected-controller.decorator.js';
import type { Response } from 'express';
import { AssetDto, AssetFileDto, CreateAssetResponseDto } from './dto/asset-response.dto.js';
import { AssetAccessResponseDto } from './dto/asset-access-response.dto.js';
import { CreateAssetDto } from './dto/create-asset.dto.js';
import { CreateAssetFileDto } from './dto/create-asset-file.dto.js';
import { UpdateAssetDto } from './dto/update-asset.dto.js';
import { UpdateAssetStatusDto } from './dto/update-asset-status.dto.js';
import { AssetListQueryDto } from './dto/asset-list-query.dto.js';
import { AssetLibraryDetailDto, AssetListResponseDto } from './dto/asset-library-response.dto.js';
import { AssetsService } from './assets.service.js';
import { AssetUploadsService } from './asset-uploads.service.js';
import { AssetAccessService } from './asset-access.service.js';

/** HTTP and permission boundary for asset library, upload, lifecycle, and preview routes. */
@ApiTags('Assets')
@ApiProtectedController()
@ApiForbiddenResponse({
  description: 'The required permission is missing, or Origin is invalid.',
})
@Controller({ path: 'assets' })
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly uploads: AssetUploadsService,
    private readonly assetAccess: AssetAccessService,
  ) {}

  // ─────────────────────────────────────────
  // GET /assets — List assets
  // ─────────────────────────────────────────

  /** Lists asset summaries for callers with asset.read permission. */
  @RequirePermission(PERMISSION.ASSET_READ)
  @Get()
  @ApiOperation({ summary: 'List assets' })
  @ApiOkResponse({
    description: 'Paginated assets with their current file summary, if any.',
    type: AssetListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Query parameters are invalid.' })
  findLibraryItems(@Query() query: AssetListQueryDto): Promise<AssetListResponseDto> {
    return this.assets.findLibraryItems(query);
  }

  // ─────────────────────────────────────────
  // GET /assets/:id — Get an asset
  // ─────────────────────────────────────────

  /** Returns an asset's current file state and lesson usage. */
  @RequirePermission(PERMISSION.ASSET_READ)
  @Get(':id')
  @ApiOperation({ summary: 'Get an asset' })
  @ApiOkResponse({
    description: 'Asset file state and where-used lessons.',
    type: AssetLibraryDetailDto,
  })
  @ApiBadRequestResponse({ description: 'The asset ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'Asset not found.' })
  findLibraryAsset(@Param('id', ParseUUIDPipe) id: string): Promise<AssetLibraryDetailDto> {
    return this.assets.findLibraryAsset(id);
  }

  // ─────────────────────────────────────────
  // GET /assets/:id/access — Get an asset access URL
  // ─────────────────────────────────────────

  /** Issues a no-store URL for a READY file; videos also set scoped CloudFront cookies. */
  @RequirePermission(PERMISSION.ASSET_READ)
  @Get(':id/access')
  @ApiOperation({ summary: 'Get an asset access URL' })
  @ApiOkResponse({
    description: 'Short-lived asset URL; VIDEO responses also set three signed playback cookies.',
    type: AssetAccessResponseDto,
  })
  @ApiBadRequestResponse({ description: 'The asset ID is not a UUID.' })
  @ApiConflictResponse({ description: 'Asset has no READY file or its video has no HLS playlist.' })
  @ApiNotFoundResponse({ description: 'Asset not found.' })
  async issueAccess(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AssetAccessResponseDto> {
    response.setHeader('Cache-Control', 'no-store');
    const access = await this.assetAccess.issueForAuthor(id, actor);
    for (const cookie of access.cookies) {
      response.cookie(cookie.name, cookie.value, cookie.options);
    }
    return access.response;
  }

  // ─────────────────────────────────────────
  // POST /assets — Create an asset
  // ─────────────────────────────────────────

  /** Creates an asset and upload attempt, returning the required presigned PUT instructions. */
  @RequirePermission(PERMISSION.ASSET_WRITE)
  @Post()
  @ApiOperation({ summary: 'Create an asset' })
  @ApiCreatedResponse({
    description: 'Asset, file, and upload instructions.',
    type: CreateAssetResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Asset details or upload metadata are invalid.' })
  create(
    @CurrentAuth() actor: AuthContext,
    @Body() body: CreateAssetDto,
  ): Promise<CreateAssetResponseDto> {
    return this.uploads.create(actor, body);
  }

  // ─────────────────────────────────────────
  // PATCH /assets/:id/status — Update an asset status
  // ─────────────────────────────────────────

  /** Archives or reactivates an asset. */
  @RequirePermission(PERMISSION.ASSET_WRITE)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update an asset status' })
  @ApiOkResponse({ description: 'Asset status updated.', type: AssetDto })
  @ApiBadRequestResponse({ description: 'The asset ID or status is invalid.' })
  @ApiNotFoundResponse({ description: 'Asset not found.' })
  updateStatus(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAssetStatusDto,
  ): Promise<AssetDto> {
    return this.assets.updateStatus(actor, id, body);
  }

  // ─────────────────────────────────────────
  // PATCH /assets/:id — Update an asset
  // ─────────────────────────────────────────

  /** Updates an asset's title. */
  @RequirePermission(PERMISSION.ASSET_WRITE)
  @Patch(':id')
  @ApiOperation({ summary: 'Update an asset' })
  @ApiOkResponse({ description: 'Asset updated.', type: AssetDto })
  @ApiBadRequestResponse({ description: 'The asset ID or title is invalid.' })
  @ApiNotFoundResponse({ description: 'Asset not found.' })
  update(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAssetDto,
  ): Promise<AssetDto> {
    return this.assets.update(actor, id, body);
  }

  // ─────────────────────────────────────────
  // DELETE /assets/:id — Delete an asset
  // ─────────────────────────────────────────

  /** Deletes an unused asset; referenced or in-flight assets return a conflict. */
  @RequirePermission(PERMISSION.ASSET_WRITE)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an asset' })
  @ApiNoContentResponse({ description: 'Asset deleted.' })
  @ApiConflictResponse({
    description: 'Asset is in use or an upload is still being processed.',
  })
  @ApiBadRequestResponse({ description: 'The asset ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'Asset not found.' })
  delete(@CurrentAuth() actor: AuthContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.assets.delete(actor, id);
  }

  // ─────────────────────────────────────────
  // POST /assets/:id/files — Replace a file
  // ─────────────────────────────────────────

  /** Starts a replacement attempt while retaining the asset identity. */
  @RequirePermission(PERMISSION.ASSET_WRITE)
  @Post(':id/files')
  @ApiOperation({ summary: 'Replace an asset file' })
  @ApiCreatedResponse({
    description: 'Asset, new file, and upload instructions.',
    type: CreateAssetResponseDto,
  })
  @ApiBadRequestResponse({ description: 'The asset ID or upload metadata is invalid.' })
  @ApiConflictResponse({ description: 'A file upload is already being processed.' })
  @ApiNotFoundResponse({ description: 'Asset not found.' })
  replaceFile(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateAssetFileDto,
  ): Promise<CreateAssetResponseDto> {
    return this.uploads.replaceFile(actor, id, body);
  }

  // ─────────────────────────────────────────
  // GET /assets/:id/files/:fileId — Get file state
  // ─────────────────────────────────────────

  /** Reads a file attempt only when it belongs to the asset in the route. */
  @RequirePermission(PERMISSION.ASSET_READ)
  @Get(':id/files/:fileId')
  @ApiOperation({ summary: 'Get asset file status' })
  @ApiOkResponse({ description: 'Asset file state.', type: AssetFileDto })
  @ApiBadRequestResponse({ description: 'The asset or file ID is not a UUID.' })
  @ApiNotFoundResponse({ description: 'Asset file not found.' })
  findFile(
    @Param('id', ParseUUIDPipe) assetId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ): Promise<AssetFileDto> {
    return this.uploads.findFile(assetId, fileId);
  }

  // ─────────────────────────────────────────
  // POST /assets/:id/files/:fileId/complete — Complete upload
  // ─────────────────────────────────────────

  /** Verifies the stored upload and advances its file lifecycle. */
  @RequirePermission(PERMISSION.ASSET_WRITE)
  @Post(':id/files/:fileId/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete an asset file upload' })
  @ApiOkResponse({ description: 'Current asset file state.', type: AssetFileDto })
  @ApiBadRequestResponse({ description: 'The asset or file ID is not a UUID.' })
  @ApiConflictResponse({ description: 'The uploaded file is not available yet.' })
  @ApiNotFoundResponse({ description: 'Asset file not found.' })
  complete(
    @CurrentAuth() actor: AuthContext,
    @Param('id', ParseUUIDPipe) assetId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ): Promise<AssetFileDto> {
    return this.uploads.complete(actor, assetId, fileId);
  }
}
