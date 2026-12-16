import {
  CancelJobCommand,
  GetJobCommand,
  JobStatus,
  MediaConvertClient,
} from '@aws-sdk/client-mediaconvert';
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { VIDEO_PROCESSING_TIMEOUT_MINUTES } from '../../config/app-constants.js';
import { AssetFileStatus, AssetType } from '../../generated/prisma/client.js';
import { AssetsRepository } from '../assets.repository.js';
import type { ProcessingVideoFile } from '../assets.types.js';
import { AssetsService } from '../assets.service.js';
import { AssetProcessorRegistry } from './asset-processor.registry.js';

const PROCESSING_VIDEO_BATCH_SIZE = 20;
const MEDIACONVERT_JOB_FAILED = 'MEDIACONVERT_JOB_FAILED';
const PROCESSING_TIMED_OUT = 'PROCESSING_TIMED_OUT';

export interface MediaConvertPollResult {
  checked: number;
  completed: number;
  failed: number;
  unchanged: number;
  errors: number;
}

/** Reconciles in-flight video files with their MediaConvert job state. */
@Injectable()
export class MediaConvertStatusService {
  private readonly timeoutMs: number;

  constructor(
    private readonly client: MediaConvertClient,
    private readonly assets: AssetsRepository,
    private readonly assetService: AssetsService,
    private readonly processors: AssetProcessorRegistry,
    private readonly logger: PinoLogger,
  ) {
    this.timeoutMs = VIDEO_PROCESSING_TIMEOUT_MINUTES * 60 * 1_000;
    this.logger.setContext(MediaConvertStatusService.name);
  }

  /** Checks at most twenty oldest processing video files and isolates failures by file. */
  async run(): Promise<MediaConvertPollResult> {
    const files = await this.assets.findProcessingVideoFiles(PROCESSING_VIDEO_BATCH_SIZE);
    const result: MediaConvertPollResult = {
      checked: files.length,
      completed: 0,
      failed: 0,
      unchanged: 0,
      errors: 0,
    };

    for (const file of files) {
      try {
        if (!file.processingJobId && !this.isTimedOut(file)) {
          // complete could not confirm the job; the same token returns it if it was created.
          await this.resubmit(file);
          result.unchanged += 1;
          continue;
        }

        const status = file.processingJobId
          ? (await this.client.send(new GetJobCommand({ Id: file.processingJobId }))).Job?.Status
          : undefined;

        if (status === JobStatus.COMPLETE) {
          const madeReady = await this.makeReady(file);
          if (madeReady) result.completed += 1;
          else result.unchanged += 1;
          continue;
        }

        if (status === JobStatus.ERROR || status === JobStatus.CANCELED) {
          if (await this.assetService.failProcessing(file.id, MEDIACONVERT_JOB_FAILED)) {
            result.failed += 1;
          } else {
            result.unchanged += 1;
          }
          continue;
        }

        if (this.isTimedOut(file)) {
          if (await this.failTimedOut(file)) {
            result.failed += 1;
          } else {
            result.unchanged += 1;
          }
          continue;
        }

        result.unchanged += 1;
      } catch (error) {
        result.errors += 1;
        const logContext = {
          err: error,
          assetId: file.assetId,
          fileId: file.id,
          ...(file.processingJobId ? { jobId: file.processingJobId } : {}),
        };
        if (this.isTimedOut(file)) {
          try {
            if (await this.failTimedOut(file)) {
              result.failed += 1;
            } else {
              result.unchanged += 1;
            }
          } catch (error) {
            result.errors += 1;
            this.logger.error(
              { ...logContext, err: error },
              'MediaConvert timeout transition failed for asset file',
            );
          }
        }
        this.logger.error(logContext, 'MediaConvert status poll failed for asset file');
      }
    }

    return result;
  }

  private async resubmit(file: ProcessingVideoFile): Promise<void> {
    const submitted = await this.processors.get(AssetType.VIDEO).process(file);
    if (!('jobId' in submitted)) {
      throw new Error('Video processor did not return a MediaConvert job ID.');
    }
    if (await this.assets.setProcessingJobId(file.id, submitted.jobId)) {
      this.logger.info(
        { assetId: file.assetId, fileId: file.id, jobId: submitted.jobId },
        'Asset processing job resubmitted',
      );
    }
  }

  /**
   * Cancels the job first so its output cannot land after the file's prefix is cleaned up.
   * Cancel is best effort: a finished or unknown job must not keep the file PROCESSING.
   */
  private async failTimedOut(file: ProcessingVideoFile): Promise<boolean> {
    if (file.processingJobId) {
      try {
        await this.client.send(new CancelJobCommand({ Id: file.processingJobId }));
      } catch (error) {
        this.logger.warn(
          { err: error, assetId: file.assetId, fileId: file.id, jobId: file.processingJobId },
          'MediaConvert job cancel failed for timed-out asset file',
        );
      }
    }
    return this.assetService.failProcessing(file.id, PROCESSING_TIMED_OUT);
  }

  private async makeReady(file: ProcessingVideoFile): Promise<boolean> {
    if (file.mimeType === null || file.sizeBytes === null) {
      throw new Error('Processing video file is missing required upload metadata.');
    }

    try {
      await this.assetService.makeReady(file.id, {
        sizeBytes: Number(file.sizeBytes),
        mimeType: file.mimeType,
        playbackKey: `assets/${file.assetId}/${file.id}/hls/index.m3u8`,
      });
      return true;
    } catch (error) {
      const current = await this.assets.findFileById(file.id);
      if (current?.status === AssetFileStatus.READY || current?.status === AssetFileStatus.FAILED) {
        return false;
      }
      throw error;
    }
  }

  private isTimedOut(file: ProcessingVideoFile): boolean {
    return Date.now() - file.updatedAt.getTime() > this.timeoutMs;
  }
}
