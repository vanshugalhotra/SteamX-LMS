import { ApiProperty } from '@nestjs/swagger';
import { PaginationResponseDto } from '../../common/pagination/pagination-response.dto.js';
import { AUDIT_ACTIONS, AUDIT_TARGET_TYPES } from '../audit-actions.js';

class AuditActorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ description: 'Name at the time of the change' })
  name!: string;

  @ApiProperty()
  steamxId!: string;

  @ApiProperty({ example: 'admin' })
  role!: string;
}

class AuditTargetDto {
  @ApiProperty({ enum: AUDIT_TARGET_TYPES })
  type!: string;

  @ApiProperty({ format: 'uuid', description: 'The record may be deleted by now' })
  id!: string;

  @ApiProperty({ description: 'Name at the time of the change' })
  name!: string;
}

export class AuditLogResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: AuditActorDto })
  actor!: AuditActorDto;

  @ApiProperty({ enum: AUDIT_ACTIONS })
  action!: string;

  @ApiProperty({ type: AuditTargetDto })
  target!: AuditTargetDto;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null for central content and admins',
  })
  schoolId!: string | null;

  @ApiProperty({
    type: 'object',
    nullable: true,
    additionalProperties: { type: 'object', properties: { old: {}, new: {} } },
    description: 'Old and new value of each changed field. A create has only new values.',
    example: { endDate: { old: '2026-12-31', new: '2027-03-31' } },
  })
  changes!: Record<string, { old: unknown; new: unknown }> | null;

  @ApiProperty({
    type: 'object',
    nullable: true,
    additionalProperties: true,
    description: 'Other names and counts, e.g. the delivery or the enrolled students',
  })
  details!: Record<string, unknown> | null;

  @ApiProperty({ type: String, nullable: true, description: 'X-Request-Id of the request' })
  requestId!: string | null;
}

export class AuditLogListResponseDto extends PaginationResponseDto<AuditLogResponseDto> {
  @ApiProperty({ type: [AuditLogResponseDto] })
  items!: AuditLogResponseDto[];
}
