import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CopyLessonDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Module that gets the copy. It can be in any course.',
  })
  @IsUUID()
  moduleId!: string;
}
