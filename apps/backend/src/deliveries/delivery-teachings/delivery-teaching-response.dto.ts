import { ApiProperty } from '@nestjs/swagger';

export class DeliveryLessonTeachingResponseDto {
  @ApiProperty({ format: 'uuid' })
  lessonId!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  taughtAt!: Date;
}
