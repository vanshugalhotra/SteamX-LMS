/**
 * Shared validation and Swagger for the list query params `q`, `sort` and `order`,
 * so every list endpoint accepts them the same way.
 */
import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../decorators/trim.decorator.js';
import { SORT_ORDERS } from './sort.js';

const MAX_SEARCH_LENGTH = 100;

/** Trimmed free-text search; an empty value after trimming means no search. */
export function SearchQuery(fields: string): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      maxLength: MAX_SEARCH_LENGTH,
      description: `Case-insensitive partial match on ${fields}`,
    }),
    Trim(),
    IsOptional(),
    IsString(),
    MaxLength(MAX_SEARCH_LENGTH),
  );
}

export function SortQuery(keys: readonly string[], defaultKey: string): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ enum: keys, default: defaultKey }),
    IsOptional(),
    IsIn(keys),
  );
}

export function SortOrderQuery(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      enum: SORT_ORDERS,
      description: 'Defaults to the natural order of the chosen sort key',
    }),
    IsOptional(),
    IsIn(SORT_ORDERS),
  );
}
