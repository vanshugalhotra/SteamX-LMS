/** Unauthenticated, unthrottled probes. The ALB and ECS call only /health/live. */
import { Controller, Get, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiOkResponse, ApiServiceUnavailableResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/decorators/public.decorator.js';
import { HealthErrorResponseDto, HealthOkResponseDto } from './dto/health-response.dto.js';
import { HealthService } from './health.service.js';

@Public()
@SkipThrottle({ user: true, ip: true, login: true })
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  // ─────────────────────────────────────────
  // GET /health/live — Liveness probe
  // ─────────────────────────────────────────

  /** Reports that the API process is responsive without checking dependencies. */
  @Get('live')
  @ApiOkResponse({ description: 'The API process is responsive.', type: HealthOkResponseDto })
  getLiveness(): HealthOkResponseDto {
    return { status: 'ok' };
  }

  // ─────────────────────────────────────────
  // GET /health/ready — Database readiness, for manual diagnosis
  // ─────────────────────────────────────────

  /**
   * Returns readiness status and sets HTTP 503 when the database check fails. Not for the ALB or
   * ECS: a database outage would make them replace every task.
   */
  @Get('ready')
  @ApiOkResponse({ description: 'The database is reachable.', type: HealthOkResponseDto })
  @ApiServiceUnavailableResponse({
    description: 'The database check failed or timed out.',
    type: HealthErrorResponseDto,
  })
  async getReadiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<HealthOkResponseDto | HealthErrorResponseDto> {
    const healthy = await this.healthService.isDatabaseReady();
    if (healthy) {
      return { status: 'ok' };
    }

    response.status(503);
    return { status: 'error', checks: { database: 'down' } };
  }
}
