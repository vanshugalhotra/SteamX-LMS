import { ApiProperty } from '@nestjs/swagger';
import { CourseThumbnailDto } from '../../curriculum/courses/dto/course-thumbnail.dto.js';
import { DeliveryStatus } from '../../generated/prisma/client.js';

export class DeliveryCourseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: CourseThumbnailDto })
  thumbnail!: CourseThumbnailDto;
}

export class DeliveryActiveTeacherDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;
}

export class DeliveryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  schoolId!: string;

  @ApiProperty()
  schoolName!: string;

  @ApiProperty({ type: DeliveryCourseDto })
  course!: DeliveryCourseDto;

  @ApiProperty({ minLength: 1, maxLength: 100 })
  label!: string;

  @ApiProperty({ example: '2026-27' })
  academicYear!: string;

  @ApiProperty({ enum: DeliveryStatus })
  status!: DeliveryStatus;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({
    description: 'Whether the school currently has course access; informational for reads.',
  })
  subscriptionActive!: boolean;

  @ApiProperty({
    type: [DeliveryActiveTeacherDto],
    description: 'Teachers assigned now whose account is ACTIVE, earliest assigned first.',
  })
  activeTeachers!: DeliveryActiveTeacherDto[];

  @ApiProperty({ type: 'integer', minimum: 0, description: 'Students with an ACTIVE enrollment.' })
  activeStudentCount!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: Date;
}
