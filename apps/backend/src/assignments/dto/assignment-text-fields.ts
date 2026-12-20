/**
 * Shared title and description rules for assignment and assignment-template request DTOs.
 * Decorators are listed bottom-up, the order stacked decorators run in, so validation details keep their order.
 */
import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
import { IsDefinedIfPresent } from '../../common/decorators/is-defined-if-present.decorator.js';
import { Trim } from '../../common/decorators/trim.decorator.js';
import { ASSIGNMENT_LIMITS } from '../blueprint/constants.js';

type AssignmentTitleOptions = { optional?: boolean; example?: string };

/** Trimmed, non-empty title. With `optional`, an omitted value skips validation. */
export function AssignmentTitle({ optional = false, example }: AssignmentTitleOptions = {}) {
  const schema = { minLength: 1, maxLength: ASSIGNMENT_LIMITS.titleMaxLength, example };
  return applyDecorators(
    MaxLength(ASSIGNMENT_LIMITS.titleMaxLength),
    IsNotEmpty(),
    IsString(),
    Trim(),
    ...(optional ? [IsDefinedIfPresent(), ApiPropertyOptional(schema)] : [ApiProperty(schema)]),
  );
}

/** Optional trimmed description; null clears it. */
export function AssignmentDescription() {
  return applyDecorators(
    MaxLength(ASSIGNMENT_LIMITS.descriptionMaxLength),
    IsString(),
    Trim(),
    ValidateIf((_object, value) => value !== undefined && value !== null),
    ApiPropertyOptional({ maxLength: ASSIGNMENT_LIMITS.descriptionMaxLength, nullable: true }),
  );
}
