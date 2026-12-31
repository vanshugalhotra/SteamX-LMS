/** Owns assignment template persistence and paginated filtering through Prisma. */
import { Injectable } from '@nestjs/common';
import { ContentStatus, Prisma } from '../../generated/prisma/client.js';
import { paginatedSearch } from '../../common/repositories/paginated-search.js';
import { searchAny } from '../../common/query/text-search.js';
import { toOrderBy, type SortOption } from '../../common/query/sort.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AssignmentBlueprint } from '../blueprint/blueprint.schema.js';
import type {
  AssignmentTemplateListQueryDto,
  CreateAssignmentTemplateDto,
  TemplateSortKey,
  UpdateAssignmentTemplateDto,
} from './dto/assignment-template-request.dto.js';

const TEMPLATE_SORTS: Record<
  TemplateSortKey,
  SortOption<Prisma.AssignmentTemplateOrderByWithRelationInput>
> = {
  updated: { defaultOrder: 'desc', orderBy: (order) => ({ updatedAt: order }) },
  title: { defaultOrder: 'asc', orderBy: (order) => ({ title: order }) },
  created: { defaultOrder: 'desc', orderBy: (order) => ({ createdAt: order }) },
};

const TEMPLATE_INCLUDE = {
  course: { select: { title: true } },
  module: { select: { title: true } },
  lesson: { select: { title: true, module: { select: { title: true } } } },
} satisfies Prisma.AssignmentTemplateInclude;

export type AssignmentTemplateRecord = Prisma.AssignmentTemplateGetPayload<{
  include: typeof TEMPLATE_INCLUDE;
}>;

@Injectable()
export class AssignmentTemplatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates a draft template with its creator and immutable course anchor. */
  create(
    body: CreateAssignmentTemplateDto,
    createdById: string,
    blueprint: AssignmentBlueprint,
  ): Promise<AssignmentTemplateRecord> {
    return this.prisma.assignmentTemplate.create({
      data: {
        courseId: body.courseId,
        moduleId: body.moduleId,
        lessonId: body.lessonId,
        title: body.title,
        description: body.description,
        createdById,
        status: ContentStatus.DRAFT,
        blueprint: toJsonInput(blueprint),
      },
      include: TEMPLATE_INCLUDE,
    });
  }

  /** Finds visible templates by filters and title search, in the requested order. */
  findMany(
    query: AssignmentTemplateListQueryDto,
    visibility: Prisma.AssignmentTemplateWhereInput,
  ): Promise<{ items: AssignmentTemplateRecord[]; total: number }> {
    // AND, not spread: a spread `status` filter would overwrite the teacher rule's ACTIVE status.
    const where: Prisma.AssignmentTemplateWhereInput = {
      AND: [
        visibility,
        query.courseId === undefined ? {} : { courseId: query.courseId },
        // A module also covers templates attached to its lessons.
        query.moduleId === undefined
          ? {}
          : { OR: [{ moduleId: query.moduleId }, { lesson: { moduleId: query.moduleId } }] },
        query.lessonId === undefined ? {} : { lessonId: query.lessonId },
        query.status === undefined ? {} : { status: query.status },
        searchAny(['title'], query.q),
      ],
    };

    return paginatedSearch({
      where,
      orderBy: toOrderBy(TEMPLATE_SORTS, query.sort, query.order),
      page: query.page,
      limit: query.limit,
      findMany: (args) =>
        this.prisma.assignmentTemplate.findMany({ ...args, include: TEMPLATE_INCLUDE }),
      count: (filter) => this.prisma.assignmentTemplate.count({ where: filter }),
    });
  }

  /** Counts copies per template; one copy per delivery, so this is the number of deliveries using it. */
  async countDeliveries(templateIds: string[]): Promise<Map<string | null, number>> {
    const groups = await this.prisma.assignment.groupBy({
      by: ['sourceTemplateId'],
      where: { sourceTemplateId: { in: templateIds } },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.sourceTemplateId, group._count._all]));
  }

  /**
   * Finds a template by ID under the caller's visibility.
   * @param visibility Predicate from templateVisibility(actor); required so no caller skips it.
   * @returns The template, or null when missing or not visible.
   */
  findById(
    id: string,
    visibility: Prisma.AssignmentTemplateWhereInput,
  ): Promise<AssignmentTemplateRecord | null> {
    return this.prisma.assignmentTemplate.findFirst({
      where: { id, ...visibility },
      include: TEMPLATE_INCLUDE,
    });
  }

  /** Applies a patch only while the template retains the status already checked by the service. */
  async update(
    id: string,
    status: ContentStatus,
    body: UpdateAssignmentTemplateDto,
    blueprint?: AssignmentBlueprint,
  ): Promise<AssignmentTemplateRecord | null> {
    const result = await this.prisma.assignmentTemplate.updateMany({
      where: { id, status },
      data: {
        ...(body.title === undefined ? {} : { title: body.title }),
        ...(body.description === undefined ? {} : { description: body.description }),
        ...(blueprint === undefined ? {} : { blueprint: toJsonInput(blueprint) }),
      },
    });
    return result.count === 0 ? null : this.reloadAfterWrite(id);
  }

  /**
   * Updates status only if the row is unchanged since the service read it. Matching updatedAt, not
   * just status, keeps a concurrent draft blueprint save from slipping past the activation check.
   */
  async updateStatus(
    current: Pick<AssignmentTemplateRecord, 'id' | 'status' | 'updatedAt'>,
    status: ContentStatus,
  ): Promise<AssignmentTemplateRecord | null> {
    const { id } = current;
    const result = await this.prisma.assignmentTemplate.updateMany({
      where: { id, status: current.status, updatedAt: current.updatedAt },
      data: { status },
    });
    return result.count === 0 ? null : this.reloadAfterWrite(id);
  }

  /** Reloads by primary key; only for rows the same call just matched. */
  private reloadAfterWrite(id: string): Promise<AssignmentTemplateRecord | null> {
    return this.prisma.assignmentTemplate.findUnique({ where: { id }, include: TEMPLATE_INCLUDE });
  }

  /** Deletes a template; foreign-key errors are left for the service to translate. */
  delete(id: string): Promise<{ id: string; title: string }> {
    return this.prisma.assignmentTemplate.delete({
      where: { id },
      select: { id: true, title: true },
    });
  }
}

/** Converts validated blueprint data to Prisma's JSON input type. */
function toJsonInput(blueprint: AssignmentBlueprint): Prisma.InputJsonValue {
  return blueprint as Prisma.InputJsonValue;
}
