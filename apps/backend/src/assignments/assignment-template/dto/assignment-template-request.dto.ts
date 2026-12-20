/** Request DTOs for assignment template endpoints. */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Allow, IsEnum, IsUUID, Validate, ValidateIf } from 'class-validator';
import { ContentStatus } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../../common/query/sort.js';
import { AssignmentBlueprintDto } from '../../blueprint/blueprint.dto.js';
import type { AssignmentBlueprintInput } from '../../blueprint/blueprint.schema.js';
import { AssignmentDescription, AssignmentTitle } from '../../dto/assignment-text-fields.js';
import { OneAssignmentAnchorConstraint } from '../../dto/one-assignment-anchor.constraint.js';

export class CreateAssignmentTemplateDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  @Validate(OneAssignmentAnchorConstraint)
  courseId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  moduleId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  lessonId?: string;

  @AssignmentTitle({ example: 'Solar system review' })
  title!: string;

  @AssignmentDescription()
  description?: string | null;

  @ApiPropertyOptional({
    type: AssignmentBlueprintDto,
    description:
      'Defaults to an empty draft blueprint with a null rubric and resubmission disabled.',
    example: {
      items: [],
      rubric: null,
      allowResubmission: false,
    },
  })
  @Allow()
  blueprint?: AssignmentBlueprintInput;
}

export class UpdateAssignmentTemplateDto {
  @AssignmentTitle({ optional: true })
  title?: string;

  @AssignmentDescription()
  description?: string | null;

  @ApiPropertyOptional({ type: AssignmentBlueprintDto })
  @Allow()
  blueprint?: AssignmentBlueprintInput;
}

export class UpdateAssignmentTemplateStatusDto {
  @ApiProperty({ enum: ContentStatus, example: ContentStatus.ACTIVE })
  @IsEnum(ContentStatus)
  status!: ContentStatus;
}

export const TEMPLATE_SORT_KEYS = ['updated', 'title', 'created'] as const;
export type TemplateSortKey = (typeof TEMPLATE_SORT_KEYS)[number];

export class AssignmentTemplateListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  moduleId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  lessonId?: string;

  @ApiPropertyOptional({ enum: ContentStatus })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(ContentStatus)
  status?: ContentStatus;
  @SearchQuery('template title')
  q?: string;

  @SortQuery(TEMPLATE_SORT_KEYS, 'updated')
  sort: TemplateSortKey = 'updated';

  @SortOrderQuery()
  order?: SortOrder;
}
