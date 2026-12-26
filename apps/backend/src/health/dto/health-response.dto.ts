/** Response bodies of the liveness and readiness probes. */
import { ApiProperty } from '@nestjs/swagger';

export class HealthOkResponseDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status!: 'ok';
}

class FailedHealthChecksDto {
  @ApiProperty({ enum: ['down'], example: 'down' })
  database!: 'down';
}

export class HealthErrorResponseDto {
  @ApiProperty({ enum: ['error'], example: 'error' })
  status!: 'error';

  @ApiProperty({ type: FailedHealthChecksDto })
  checks!: FailedHealthChecksDto;
}
