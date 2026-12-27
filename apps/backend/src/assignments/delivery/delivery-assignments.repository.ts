/** Persists delivery assignment lifecycle operations and page-level aggregate counts. */
import { Injectable } from '@nestjs/common';
import {
  AssignmentStatus,
  EnrollmentStatus,
  Prisma,
  SubmissionStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { paginatedSearch } from '../../common/repositories/paginated-search.js';
import { searchAny } from '../../common/query/text-search.js';
import { toOrderBy, type SortOption } from '../../common/query/sort.js';
import { assignmentAnchorReleasedSql } from '../../entitlement/learning-visibility.js';
import type { AssignmentBlueprint } from '../blueprint/blueprint.schema.js';
import type {
  DeliveryAssignmentListQueryDto,
  DeliveryAssignmentSortKey,
  UpdateDeliveryAssignmentDto,
} from '../dto/delivery-assignment-request.dto.js';

const DELIVERY_ASSIGNMENT_SORTS: Record<
  DeliveryAssignmentSortKey,
  SortOption<Prisma.AssignmentOrderByWithRelationInput>
> = {
  updated: { defaultOrder: 'desc', orderBy: (order) => ({ updatedAt: order }) },
  // Drafts without a due date go last in either direction.
  due: { defaultOrder: 'asc', orderBy: (order) => ({ dueAt: { sort: order, nulls: 'last' } }) },
  title: { defaultOrder: 'asc', orderBy: (order) => ({ title: order }) },
  created: { defaultOrder: 'desc', orderBy: (order) => ({ createdAt: order }) },
};

const ASSIGNMENT_LIST_SELECT = {
  id: true,
  title: true,
  status: true,
  dueAt: true,
  moduleId: true,
  lessonId: true,
  allowResubmission: true,
  rubric: true,
  sourceTemplateId: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AssignmentSelect;

const ASSIGNMENT_DETAIL_INCLUDE = {
  items: {
    orderBy: { position: 'asc' },
    include: { options: { orderBy: { position: 'asc' } } },
  },
} satisfies Prisma.AssignmentInclude;

export type AssignmentCounts = {
  itemCount: number;
  /** Every submission, also from removed students: any of them locks content and blocks deletion. */
  submissionCount: number;
  /** Actively enrolled students only, like the grading list; includes graded work. */
  submittedCount: number;
  gradedCount: number;
};

export type AssignmentListRecord = Prisma.AssignmentGetPayload<{
  select: typeof ASSIGNMENT_LIST_SELECT;
}>;
export type AssignmentDetailRecord = Prisma.AssignmentGetPayload<{
  include: typeof ASSIGNMENT_DETAIL_INCLUDE;
}>;

/** Stores delivery-scoped assignments, their content, and their summary aggregates. */
@Injectable()
export class DeliveryAssignmentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates an assignment and its complete nested item content in one transaction. */
  create(data: {
    id?: string;
    schoolId: string;
    deliveryId: string;
    courseId: string;
    moduleId: string | null;
    lessonId: string | null;
    title: string;
    description: string | null;
    dueAt: Date | null;
    createdById: string;
    blueprint: AssignmentBlueprint;
    sourceTemplateId?: string;
  }): Promise<AssignmentDetailRecord> {
    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.create({
        data: {
          ...(data.id === undefined ? {} : { id: data.id }),
          schoolId: data.schoolId,
          deliveryId: data.deliveryId,
          courseId: data.courseId,
          moduleId: data.moduleId,
          lessonId: data.lessonId,
          title: data.title,
          description: data.description,
          dueAt: data.dueAt,
          createdById: data.createdById,
          allowResubmission: data.blueprint.allowResubmission,
          rubric: jsonValue(data.blueprint.rubric),
          ...(data.sourceTemplateId === undefined
            ? {}
            : { sourceTemplateId: data.sourceTemplateId }),
        },
      });
      await this.insertItems(tx, assignment.id, data.blueprint);
      return this.requireDetail(tx, assignment.id, data.deliveryId);
    });
  }

  /** Lists assignment summaries under one delivery with filters, title search and sort. */
  findMany(
    deliveryId: string,
    query: DeliveryAssignmentListQueryDto,
  ): Promise<{ items: AssignmentListRecord[]; total: number }> {
    const where: Prisma.AssignmentWhereInput = {
      deliveryId,
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.moduleId === undefined ? {} : { moduleId: query.moduleId }),
      ...(query.lessonId === undefined ? {} : { lessonId: query.lessonId }),
      // Active students only, like the grading list; removed students cannot be graded there.
      ...(query.needsGrading
        ? {
            submissions: {
              some: {
                status: SubmissionStatus.SUBMITTED,
                enrollment: { status: EnrollmentStatus.ACTIVE },
              },
            },
          }
        : {}),
      ...searchAny(['title'], query.q),
    };
    return paginatedSearch({
      where,
      orderBy: toOrderBy(DELIVERY_ASSIGNMENT_SORTS, query.sort, query.order),
      page: query.page,
      limit: query.limit,
      findMany: (args) =>
        this.prisma.assignment.findMany({ ...args, select: ASSIGNMENT_LIST_SELECT }),
      count: (filter) => this.prisma.assignment.count({ where: filter }),
    });
  }

  /** Reads item and submission counts using three grouped queries for the requested page. */
  async findCounts(assignmentIds: string[]): Promise<Map<string, AssignmentCounts>> {
    const counts = new Map<string, AssignmentCounts>();
    for (const id of assignmentIds) {
      counts.set(id, { itemCount: 0, submissionCount: 0, submittedCount: 0, gradedCount: 0 });
    }
    if (assignmentIds.length === 0) {
      return counts;
    }
    const [itemGroups, submissionGroups, activeGroups] = await Promise.all([
      this.prisma.assignmentItem.groupBy({
        by: ['assignmentId'],
        where: { assignmentId: { in: assignmentIds } },
        _count: { _all: true },
      }),
      this.prisma.submission.groupBy({
        by: ['assignmentId'],
        where: { assignmentId: { in: assignmentIds } },
        _count: { _all: true },
      }),
      this.prisma.submission.groupBy({
        by: ['assignmentId', 'status'],
        where: {
          assignmentId: { in: assignmentIds },
          enrollment: { status: EnrollmentStatus.ACTIVE },
        },
        _count: { _all: true },
      }),
    ]);
    for (const group of itemGroups) {
      const count = counts.get(group.assignmentId);
      if (count) {
        count.itemCount = group._count._all;
      }
    }
    for (const group of submissionGroups) {
      const count = counts.get(group.assignmentId);
      if (count) {
        count.submissionCount = group._count._all;
      }
    }
    for (const group of activeGroups) {
      const count = counts.get(group.assignmentId);
      if (count) {
        count.submittedCount += group._count._all;
        if (group.status === SubmissionStatus.GRADED) {
          count.gradedCount = group._count._all;
        }
      }
    }
    return counts;
  }

  /** Returns which of the assignments have an anchor open to students, whatever their status. */
  async findReleasedAnchorIds(assignmentIds: string[]): Promise<Set<string>> {
    if (assignmentIds.length === 0) {
      return new Set();
    }
    const rows = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT a.id::text AS id
      FROM assignments a
      WHERE a.id = ANY(${assignmentIds}::uuid[])
        AND ${assignmentAnchorReleasedSql('a')}
    `);
    return new Set(rows.map(({ id }) => id));
  }

  /** Finds an assignment only when it belongs to the already-visible delivery. */
  findById(deliveryId: string, id: string): Promise<AssignmentDetailRecord | null> {
    return this.prisma.assignment.findFirst({
      where: { deliveryId, id },
      include: ASSIGNMENT_DETAIL_INCLUDE,
    });
  }

  /** Applies a patch and replaces item and option rows atomically when supplied. */
  async update(
    deliveryId: string,
    id: string,
    currentStatus: AssignmentStatus,
    body: UpdateDeliveryAssignmentDto,
    items: AssignmentBlueprint['items'] | undefined,
    rubric: AssignmentBlueprint['rubric'] | undefined,
  ): Promise<AssignmentDetailRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockAssignment(tx, deliveryId, id, currentStatus))) {
        return null;
      }
      if (items !== undefined) {
        await tx.assignmentItemOption.deleteMany({
          where: { item: { is: { assignmentId: id } } },
        });
        await tx.assignmentItem.deleteMany({ where: { assignmentId: id } });
        await this.insertItems(tx, id, { items });
      }
      const update = await tx.assignment.updateMany({
        where: { id, deliveryId },
        data: {
          ...(body.title === undefined ? {} : { title: body.title }),
          ...(body.description === undefined ? {} : { description: body.description }),
          ...(body.dueAt === undefined
            ? {}
            : { dueAt: body.dueAt === null ? null : new Date(body.dueAt) }),
          ...(body.allowResubmission === undefined
            ? {}
            : { allowResubmission: body.allowResubmission }),
          ...(rubric === undefined ? {} : { rubric: jsonValue(rubric) }),
        },
      });
      if (update.count === 0) {
        return null;
      }
      return this.requireDetail(tx, id, deliveryId);
    });
  }

  /**
   * Changes a DRAFT or UNPUBLISHED assignment to PUBLISHED with a stable first timestamp.
   * `assertPublishable` runs on the row read under the lock: an edit that committed after the
   * caller's own checks is validated here before the status changes. Its error aborts the transaction.
   */
  async publish(
    deliveryId: string,
    id: string,
    currentStatus: AssignmentStatus,
    publishedAt: Date,
    assertPublishable: (assignment: AssignmentDetailRecord) => void,
  ): Promise<AssignmentDetailRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockAssignment(tx, deliveryId, id, currentStatus))) return null;
      assertPublishable(await this.requireDetail(tx, id, deliveryId));
      const changed = await tx.assignment.updateMany({
        where: { id, deliveryId, status: currentStatus },
        data: { status: AssignmentStatus.PUBLISHED, publishedAt },
      });
      return changed.count === 0 ? null : this.requireDetail(tx, id, deliveryId);
    });
  }

  /** Changes a PUBLISHED assignment to UNPUBLISHED without clearing its first publish time. */
  async unpublish(
    deliveryId: string,
    id: string,
    currentStatus: AssignmentStatus,
  ): Promise<AssignmentDetailRecord | null> {
    // The status predicate makes the change atomic; a concurrent change leaves count 0.
    const changed = await this.prisma.assignment.updateMany({
      where: { id, deliveryId, status: currentStatus },
      data: { status: AssignmentStatus.UNPUBLISHED },
    });
    return changed.count === 0 ? null : this.findById(deliveryId, id);
  }

  /** Deletes options, items, and an assignment in one transaction when it has no submissions. */
  deleteIfUnused(deliveryId: string, id: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.lockAssignment(tx, deliveryId, id))) return false;
      if ((await tx.submission.count({ where: { assignmentId: id } })) > 0) {
        return false;
      }
      await tx.assignment.updateMany({
        where: { id, deliveryId, status: AssignmentStatus.PUBLISHED },
        data: { status: AssignmentStatus.UNPUBLISHED },
      });
      await tx.assignmentItemOption.deleteMany({
        where: { item: { is: { assignmentId: id } } },
      });
      await tx.assignmentItem.deleteMany({ where: { assignmentId: id } });
      const deleted = await tx.assignment.deleteMany({ where: { id, deliveryId } });
      return deleted.count > 0;
    });
  }

  /**
   * Locks the assignment row (optionally only in `status`) for the rest of the transaction.
   * FOR NO KEY UPDATE conflicts with the FOR SHARE the submission trigger takes, so a first
   * submission cannot slip in while content is replaced or the assignment is deleted.
   */
  private async lockAssignment(
    tx: Prisma.TransactionClient,
    deliveryId: string,
    id: string,
    status?: AssignmentStatus,
  ): Promise<boolean> {
    const statusFilter =
      status === undefined
        ? Prisma.empty
        : Prisma.sql`AND "status" = ${status}::"assignment_status"`;
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id"
      FROM "assignments"
      WHERE "id" = ${id}::uuid
        AND "delivery_id" = ${deliveryId}::uuid
        ${statusFilter}
      FOR NO KEY UPDATE
    `;
    return rows.length > 0;
  }

  /** Inserts each item with its options in the requested array order. */
  private async insertItems(
    tx: Prisma.TransactionClient,
    assignmentId: string,
    blueprint: Pick<AssignmentBlueprint, 'items'>,
  ): Promise<void> {
    for (const [index, item] of blueprint.items.entries()) {
      await tx.assignmentItem.create({
        data: {
          assignmentId,
          position: index + 1,
          type: item.type,
          prompt: item.prompt,
          config: item.config === undefined ? Prisma.DbNull : jsonValue(item.config),
          options: {
            create: (item.options ?? []).map((option, optionIndex) => ({
              position: optionIndex + 1,
              text: option.text,
              isCorrect: option.isCorrect,
            })),
          },
        },
      });
    }
  }

  /** Loads a newly written assignment with its ordered nested content. */
  private async requireDetail(
    tx: Prisma.TransactionClient,
    id: string,
    deliveryId: string,
  ): Promise<AssignmentDetailRecord> {
    const record = await tx.assignment.findFirst({
      where: { id, deliveryId },
      include: ASSIGNMENT_DETAIL_INCLUDE,
    });
    if (!record) {
      throw new Error('Expected assignment to exist after a successful write.');
    }
    return record;
  }
}

/** Converts nullable JSON values to Prisma's explicit database-null input. */
function jsonValue(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value === null
    ? Prisma.DbNull
    : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue);
}
