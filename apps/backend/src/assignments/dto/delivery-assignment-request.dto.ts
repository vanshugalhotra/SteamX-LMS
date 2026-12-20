/** Request DTOs for teacher-managed delivery assignments. */
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  Allow,
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Validate,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AssignmentStatus } from '../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import {
  SearchQuery,
  SortOrderQuery,
  SortQuery,
} from '../../common/query/list-query.decorators.js';
import type { SortOrder } from '../../common/query/sort.js';
import { Trim } from '../../common/decorators/trim.decorator.js';
import { ASSIGNMENT_LIMITS, RUBRIC_SIZE } from '../blueprint/constants.js';
import { AssignmentBlueprintDto, AssignmentItemDto } from '../blueprint/blueprint.dto.js';
import type {
  AssignmentBlueprintInput,
  AssignmentRubricItem,
} from '../blueprint/blueprint.schema.js';
import { AssignmentDescription, AssignmentTitle } from './assignment-text-fields.js';
import { OneAssignmentAnchorConstraint } from './one-assignment-anchor.constraint.js';

/** Validates the optional rubric text supplied when copying a template. */
export class AssignmentRubricOverrideDto implements AssignmentRubricItem {
  @ApiProperty({ minLength: 1, maxLength: ASSIGNMENT_LIMITS.rubric.nameMaxLength })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(ASSIGNMENT_LIMITS.rubric.nameMaxLength)
  name!: string;

  @ApiProperty({ maxLength: ASSIGNMENT_LIMITS.rubric.descriptionMaxLength, nullable: true })
  @Allow()
  description!: string | null;
}

export class CreateDeliveryAssignmentDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Optional client-supplied primary key.' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @AssignmentTitle()
  title!: string;

  @AssignmentDescription()
  description?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsDateString({ strict: true })
  dueAt?: string | null;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  @Validate(OneAssignmentAnchorConstraint)
  moduleId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  lessonId?: string;

  @ApiPropertyOptional({
    type: AssignmentBlueprintDto,
    description: 'Defaults to an empty draft blueprint with a null rubric.',
  })
  @Allow()
  blueprint?: AssignmentBlueprintInput;
}

export class CreateDeliveryAssignmentFromTemplateDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  templateId!: string;

  @AssignmentTitle({ optional: true })
  title?: string;

  @AssignmentDescription()
  description?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsDateString({ strict: true })
  dueAt?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  allowResubmission?: boolean;

  @ApiPropertyOptional({
    type: AssignmentRubricOverrideDto,
    isArray: true,
    minItems: RUBRIC_SIZE,
    maxItems: RUBRIC_SIZE,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMinSize(RUBRIC_SIZE)
  @ArrayMaxSize(RUBRIC_SIZE)
  @ValidateNested({ each: true })
  @Type(() => AssignmentRubricOverrideDto)
  rubric?: AssignmentRubricOverrideDto[];
}

export class UpdateDeliveryAssignmentDto {
  @AssignmentTitle({ optional: true })
  title?: string;

  @AssignmentDescription()
  description?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsDateString({ strict: true })
  dueAt?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  allowResubmission?: boolean;

  @ApiPropertyOptional({
    type: AssignmentRubricOverrideDto,
    isArray: true,
    minItems: RUBRIC_SIZE,
    maxItems: RUBRIC_SIZE,
    nullable: true,
  })
  @Allow()
  rubric?: AssignmentBlueprintInput['rubric'];

  @ApiPropertyOptional({
    type: AssignmentItemDto,
    isArray: true,
    maxItems: ASSIGNMENT_LIMITS.maxItems,
  })
  @Allow()
  items?: AssignmentBlueprintInput['items'];
}

export const DELIVERY_ASSIGNMENT_SORT_KEYS = ['updated', 'due', 'title', 'created'] as const;
export type DeliveryAssignmentSortKey = (typeof DELIVERY_ASSIGNMENT_SORT_KEYS)[number];

export class DeliveryAssignmentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AssignmentStatus })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(AssignmentStatus)
  status?: AssignmentStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  moduleId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  lessonId?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Only assignments with at least one submission waiting for a grade',
  })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  needsGrading = false;

  @SearchQuery('assignment title')
  q?: string;

  @SortQuery(DELIVERY_ASSIGNMENT_SORT_KEYS, 'updated')
  sort: DeliveryAssignmentSortKey = 'updated';

  @SortOrderQuery()
  order?: SortOrder;
}
