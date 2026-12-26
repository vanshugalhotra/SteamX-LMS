/** Response DTOs for assignment template endpoints. */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentStatus } from '../../../generated/prisma/client.js';
import { PaginationResponseDto } from '../../../common/pagination/pagination-response.dto.js';
import { AssignmentBlueprintDto } from '../../blueprint/blueprint.dto.js';
import { ASSIGNMENT_ITEM_TYPE, ASSIGNMENT_LIMITS } from '../../blueprint/constants.js';
import type { AssignmentBlueprint, AssignmentItemType } from '../../blueprint/blueprint.schema.js';

export class AssignmentTemplateSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  courseId!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  moduleId!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  lessonId!: string | null;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "The linked module, or the linked lesson's module.",
  })
  moduleTitle!: string | null;

  @ApiProperty({ type: String, nullable: true })
  lessonTitle!: string | null;

  @ApiProperty({ maxLength: ASSIGNMENT_LIMITS.titleMaxLength })
  title!: string;

  @ApiProperty({ enum: ContentStatus })
  status!: ContentStatus;

  @ApiProperty({ minimum: 0 })
  itemCount!: number;

  @ApiProperty({ enum: ASSIGNMENT_ITEM_TYPE, isArray: true })
  itemTypes!: AssignmentItemType[];

  @ApiProperty()
  hasRubric!: boolean;

  @ApiProperty()
  allowResubmission!: boolean;

  @ApiPropertyOptional({
    minimum: 0,
    description: 'Deliveries with a copy of this template. Admin list and detail only.',
  })
  deliveryCount?: number;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;
}

export class AssignmentTemplateResponseDto extends AssignmentTemplateSummaryDto {
  @ApiProperty({ maxLength: ASSIGNMENT_LIMITS.descriptionMaxLength, nullable: true })
  description!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  createdById!: string | null;

  @ApiProperty({ type: AssignmentBlueprintDto })
  blueprint!: AssignmentBlueprint;
}

export class AssignmentTemplateListResponseDto extends PaginationResponseDto<AssignmentTemplateSummaryDto> {
  @ApiProperty({ type: [AssignmentTemplateSummaryDto] })
  override items!: AssignmentTemplateSummaryDto[];
}
