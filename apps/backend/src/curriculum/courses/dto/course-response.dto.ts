import { ApiProperty } from '@nestjs/swagger';
import { ContentStatus } from '../../../generated/prisma/client.js';
import { CourseThumbnailDto } from './course-thumbnail.dto.js';

export class CourseResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ maxLength: 200 })
  title!: string;

  @ApiProperty({ type: String, nullable: true, maxLength: 2000 })
  description!: string | null;

  @ApiProperty({ type: CourseThumbnailDto })
  thumbnail!: CourseThumbnailDto;

  @ApiProperty({ enum: ContentStatus })
  status!: ContentStatus;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}
