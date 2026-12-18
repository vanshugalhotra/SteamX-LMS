/**
 * Polls MediaConvert for in-flight video files. Each failed video gets one error line; a poll that
 * keeps failing for the same file is logged once (warn) until the file times out (error).
 */
import {
  CancelJobCommand,
  GetJobCommand,
  type Job,
  JobStatus,
  MediaConvertClient,
} from '@aws-sdk/client-mediaconvert';
import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { RepeatedFailures } from '../../common/repeated-failures.js';
import { VIDEO_PROCESSING_TIMEOUT_MINUTES } from '../../config/app-constants.js';
import { scrubErrorText } from '../../logging/serialize-error.js';
import { AssetFileStatus } from '../../generated/prisma/client.js';
import { PROCESSING_TIMED_OUT } from '../asset-rules.js';
import { AssetsRepository } from '../assets.repository.js';
import type { ProcessingVideoFile } from '../assets.types.js';
import { AssetsService } from '../assets.service.js';

const PROCESSING_VIDEO_BATCH_SIZE = 20;
const MEDIACONVERT_JOB_FAILED = 'MEDIACONVERT_JOB_FAILED';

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
  // No stuck threshold: the processing timeout already ends a file whose polls keep failing.
  private readonly pollFailures = new RepeatedFailures();

  constructor(
    private readonly client: MediaConvertClient,
    private readonly assets: AssetsRepository,
    private readonly assetService: AssetsService,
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
        const job = file.processingJobId
          ? (await this.client.send(new GetJobCommand({ Id: file.processingJobId }))).Job
          : undefined;
        const status = job?.Status;

        if (status === JobStatus.COMPLETE) {
          const madeReady = await this.makeReady(file);
          if (madeReady) result.completed += 1;
          else result.unchanged += 1;
          this.pollFailures.resolve(file.id);
          continue;
        }

        if (status === JobStatus.ERROR || status === JobStatus.CANCELED) {
          if (await this.assetService.failProcessing(file.id, MEDIACONVERT_JOB_FAILED)) {
            result.failed += 1;
            this.logVideoFailed(file, MEDIACONVERT_JOB_FAILED, { job });
          } else {
            result.unchanged += 1;
          }
          this.pollFailures.resolve(file.id);
          continue;
        }

        if (this.isTimedOut(file)) {
          this.countTimeout(result, await this.failTimedOut(file));
          continue;
        }

        result.unchanged += 1;
        this.pollFailures.resolve(file.id);
      } catch (error) {
        result.errors += 1;
        await this.handlePollFailure(file, error, result);
      }
    }

    return result;
  }

  /**
   * A timed-out file is failed even when its poll fails, so a MediaConvert outage cannot keep it
   * PROCESSING forever. Otherwise the poll failure is logged once per file and retried next run.
   */
  private async handlePollFailure(
    file: ProcessingVideoFile,
    pollError: unknown,
    result: MediaConvertPollResult,
  ): Promise<void> {
    const fields = this.fileFields(file);
    if (!this.isTimedOut(file)) {
      if (this.pollFailures.record(file.id)?.kind === 'first') {
        this.logger.warn(
          { ...fields, err: pollError },
          'MediaConvert status poll failed; will retry',
        );
      }
      return;
    }

    try {
      this.countTimeout(result, await this.failTimedOut(file, pollError));
    } catch (transitionError) {
      result.errors += 1;
      // One line for both failures; only `err` goes through the scrubbing serializer.
      this.logger.error(
        {
          ...fields,
          err: new AggregateError(
            [pollError, transitionError],
            'Poll and timeout transition failed',
          ),
        },
        'MediaConvert timed-out asset file could not be marked failed',
      );
    }
  }

  private countTimeout(result: MediaConvertPollResult, failed: boolean): void {
    if (failed) result.failed += 1;
    else result.unchanged += 1;
  }

  /**
   * Cancels the job first so its output cannot land after the file's prefix is cleaned up.
   * Cancel is best effort: a finished or unknown job must not keep the file PROCESSING.
   */
  private async failTimedOut(file: ProcessingVideoFile, pollError?: unknown): Promise<boolean> {
    if (file.processingJobId) {
      try {
        await this.client.send(new CancelJobCommand({ Id: file.processingJobId }));
      } catch (error) {
        this.logger.warn(
          { ...this.fileFields(file), err: error },
          'MediaConvert job cancel failed for timed-out asset file',
        );
      }
    }
    const failed = await this.assetService.failProcessing(file.id, PROCESSING_TIMED_OUT);
    this.pollFailures.resolve(file.id);
    if (failed) {
      this.logVideoFailed(file, PROCESSING_TIMED_OUT, { pollError });
    }
    return failed;
  }

  /** The upload has already passed type and signature checks, so a failed transcode needs a look. */
  private logVideoFailed(
    file: ProcessingVideoFile,
    reason: string,
    detail: { job?: Job; pollError?: unknown },
  ): void {
    this.logger.error(
      {
        ...this.fileFields(file),
        reason,
        ...(detail.job?.Status ? { jobStatus: detail.job.Status } : {}),
        ...(detail.job?.ErrorCode === undefined
          ? {}
          : { mediaConvertErrorCode: detail.job.ErrorCode }),
        // MediaConvert messages can quote s3:// input paths; scrub them like any error text.
        ...(detail.job?.ErrorMessage
          ? { mediaConvertErrorMessage: scrubErrorText(detail.job.ErrorMessage) }
          : {}),
        ...(detail.pollError === undefined ? {} : { err: detail.pollError }),
      },
      'Video processing failed',
    );
  }

  private fileFields(file: ProcessingVideoFile) {
    return {
      assetId: file.assetId,
      fileId: file.id,
      ...(file.processingJobId ? { jobId: file.processingJobId } : {}),
    };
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
