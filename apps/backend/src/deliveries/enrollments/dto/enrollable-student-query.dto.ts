import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../../common/decorators/trim.decorator.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';

/** A required search keeps the picker a lookup, not a browsable school directory. */
export class EnrollableStudentQueryDto extends PaginationQueryDto {
  @ApiProperty({ minLength: 2, maxLength: 100, description: 'Matches name or SteamX ID.' })
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  search!: string;
}
