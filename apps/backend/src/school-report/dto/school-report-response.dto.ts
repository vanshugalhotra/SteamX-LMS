import { ApiProperty } from '@nestjs/swagger';
import { SubscriptionStatus } from '../../entitlement/subscription-term.js';
import { DeliveryStatus } from '../../generated/prisma/client.js';
import { SchoolResponseDto } from '../../schools/dto/school-response.dto.js';

export const REPORT_ATTENTION_REASONS = [
  'SUBSCRIPTION_ENDING',
  'SUBSCRIPTION_EXPIRED',
  'NO_DELIVERY',
  'NO_TEACHER',
  'NO_STUDENTS',
] as const;
export type ReportAttentionReason = (typeof REPORT_ATTENTION_REASONS)[number];

export class ReportAttentionDto {
  @ApiProperty({ enum: REPORT_ATTENTION_REASONS })
  reason!: ReportAttentionReason;

  @ApiProperty()
  courseTitle!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Only for NO_TEACHER and NO_STUDENTS' })
  deliveryLabel!: string | null;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Last day of the subscription, only for the two subscription reasons',
  })
  endDate!: string | null;
}

export class ReportCourseCountsDto {
  @ApiProperty({ description: 'Courses with a subscription today' })
  active!: number;

  @ApiProperty({ description: 'Part of `active`: ends within 30 days and is not renewed' })
  endingSoon!: number;

  @ApiProperty({ description: 'Courses whose first or next subscription starts later' })
  upcoming!: number;

  @ApiProperty({ description: 'Courses with past subscriptions only' })
  expired!: number;
}

/** Lessons taught, out of the lessons that can be taught. */
export class ReportTaughtDto {
  @ApiProperty({ description: 'Marked as taught so far' })
  taught!: number;

  @ApiProperty({
    description: 'ACTIVE lessons in ACTIVE modules, plus lessons archived after they were taught',
  })
  total!: number;
}

export class ReportTotalsDto extends ReportTaughtDto {
  @ApiProperty({ description: 'Active accounts today' })
  students!: number;

  @ApiProperty({ description: 'Active accounts today' })
  teachers!: number;

  @ApiProperty()
  classSections!: number;

  @ApiProperty({ type: ReportCourseCountsDto })
  courses!: ReportCourseCountsDto;

  @ApiProperty({ description: 'Marked as taught in the report period' })
  taughtInPeriod!: number;
}

export class ReportSubscriptionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'date' })
  startDate!: string;

  @ApiProperty({ type: String, format: 'date' })
  endDate!: string;

  @ApiProperty({ enum: SubscriptionStatus })
  status!: SubscriptionStatus;
}

export class ReportModuleDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;
}

export class ReportDeliveryModuleDto extends ReportTaughtDto {
  @ApiProperty({ format: 'uuid' })
  moduleId!: string;
}

export class ReportDeliveryDto extends ReportTaughtDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty()
  academicYear!: string;

  @ApiProperty({ enum: DeliveryStatus })
  status!: DeliveryStatus;

  @ApiProperty({ type: [String], description: 'Names of the current teachers' })
  teachers!: string[];

  @ApiProperty({ description: 'ACTIVE enrollments' })
  studentCount!: number;

  @ApiProperty({ description: 'Marked as taught in the report period' })
  taughtInPeriod!: number;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Latest day a lesson was marked as taught, in any period',
  })
  lastTaughtOn!: string | null;

  @ApiProperty({
    type: [ReportDeliveryModuleDto],
    description: 'One per module of the course, in order',
  })
  modules!: ReportDeliveryModuleDto[];
}

export class ReportCourseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ type: [ReportSubscriptionDto], description: 'Those that overlap the period' })
  subscriptions!: ReportSubscriptionDto[];

  @ApiProperty({ description: 'ACTIVE deliveries' })
  activeDeliveries!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: "Limit of today's subscription; null without one",
  })
  maxDeliveries!: number | null;

  @ApiProperty({ type: [ReportModuleDto], description: 'Modules with lessons to teach, in order' })
  modules!: ReportModuleDto[];

  @ApiProperty({
    type: [ReportDeliveryDto],
    description: 'ACTIVE deliveries, and others with a lesson taught in the period',
  })
  deliveries!: ReportDeliveryDto[];
}

export class SchoolReportResponseDto {
  @ApiProperty({ type: SchoolResponseDto })
  school!: SchoolResponseDto;

  @ApiProperty({ type: ReportTotalsDto })
  totals!: ReportTotalsDto;

  @ApiProperty({ type: [ReportAttentionDto], description: 'As of today, whatever the period' })
  attention!: ReportAttentionDto[];

  @ApiProperty({ type: [ReportCourseDto], description: 'By title' })
  courses!: ReportCourseDto[];
}
