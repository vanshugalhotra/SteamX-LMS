import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class PurgeSchoolDto {
  @ApiProperty({ example: 'AB-12', description: 'Exact school code used as purge confirmation.' })
  @IsString()
  @IsNotEmpty()
  confirmSchoolCode!: string;
}
