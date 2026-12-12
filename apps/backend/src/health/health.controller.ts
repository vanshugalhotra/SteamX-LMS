import { Controller, Get, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiOkResponse, ApiServiceUnavailableResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator.js';
import type { Env } from '../config/env.schema.js';
import { HealthLiveResponseDto } from './dto/health-live-response.dto.js';
import { HealthService } from './health.service.js';

@Public()
@SkipThrottle({ user: true, ip: true, login: true })
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Reports that the API process is responsive without checking dependencies. */
  @Get('live')
  @ApiOkResponse({ description: 'The API process is responsive.', type: HealthLiveResponseDto })
  getLiveness(): HealthLiveResponseDto {
    return { status: 'ok', version: this.config.get('GIT_SHA', { infer: true }) };
  }

  /** Returns readiness status and sets HTTP 503 when the database check fails. */
  @Get('ready')
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { status: { type: 'string', enum: ['ok'] } },
      required: ['status'],
    },
  })
  @ApiServiceUnavailableResponse({
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['error'] },
        checks: {
          type: 'object',
          properties: { database: { type: 'string', enum: ['down'] } },
          required: ['database'],
        },
      },
      required: ['status', 'checks'],
    },
  })
  async getReadiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: 'ok' } | { status: 'error'; checks: { database: 'down' } }> {
    const healthy = await this.healthService.isDatabaseReady();
    if (healthy) {
      return { status: 'ok' };
    }

    response.status(503);
    return { status: 'error', checks: { database: 'down' } };
  }
}
