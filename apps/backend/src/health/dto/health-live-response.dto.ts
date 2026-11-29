import { ApiProperty } from '@nestjs/swagger';

export class HealthLiveResponseDto {
  @ApiProperty({ enum: ['ok'], example: 'ok' })
  status = 'ok' as const;

  @ApiProperty({ example: 'abc1234', description: 'The deployed application image tag.' })
  version!: string;
}
