/** Owns assignment template persistence and paginated filtering through Prisma. */
import { Injectable } from '@nestjs/common';
import { ContentStatus, Prisma } from '../../generated/prisma/client.js';
import type { AssignmentTemplate } from '../../generated/prisma/client.js';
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

@Injectable()
export class AssignmentTemplatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates a draft template with its creator and immutable course anchor. */
  create(
    body: CreateAssignmentTemplateDto,
    createdById: string,
    blueprint: AssignmentBlueprint,
  ): Promise<AssignmentTemplate> {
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
    });
  }

  /** Finds visible templates by filters and title search, in the requested order. */
  findMany(
    query: AssignmentTemplateListQueryDto,
    visibility: Prisma.AssignmentTemplateWhereInput,
  ): Promise<{ items: AssignmentTemplate[]; total: number }> {
    // AND, not spread: a spread `status` filter would overwrite the teacher rule's ACTIVE status.
    const where: Prisma.AssignmentTemplateWhereInput = {
      AND: [
        visibility,
        query.courseId === undefined ? {} : { courseId: query.courseId },
        query.moduleId === undefined ? {} : { moduleId: query.moduleId },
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
      findMany: (args) => this.prisma.assignmentTemplate.findMany(args),
      count: (filter) => this.prisma.assignmentTemplate.count({ where: filter }),
    });
  }

  /**
   * Finds a template by ID under the caller's visibility.
   * @param visibility Predicate from templateVisibility(actor); required so no caller skips it.
   * @returns The template, or null when missing or not visible.
   */
  findById(
    id: string,
    visibility: Prisma.AssignmentTemplateWhereInput,
  ): Promise<AssignmentTemplate | null> {
    return this.prisma.assignmentTemplate.findFirst({ where: { id, ...visibility } });
  }

  /** Applies a patch only while the template retains the status already checked by the service. */
  async update(
    id: string,
    status: ContentStatus,
    body: UpdateAssignmentTemplateDto,
    blueprint?: AssignmentBlueprint,
  ): Promise<AssignmentTemplate | null> {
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
    current: Pick<AssignmentTemplate, 'id' | 'status' | 'updatedAt'>,
    status: ContentStatus,
  ): Promise<AssignmentTemplate | null> {
    const { id } = current;
    const result = await this.prisma.assignmentTemplate.updateMany({
      where: { id, status: current.status, updatedAt: current.updatedAt },
      data: { status },
    });
    return result.count === 0 ? null : this.reloadAfterWrite(id);
  }

  /** Reloads by primary key; only for rows the same call just matched. */
  private reloadAfterWrite(id: string): Promise<AssignmentTemplate | null> {
    return this.prisma.assignmentTemplate.findUnique({ where: { id } });
  }

  /** Deletes a template; foreign-key errors are left for the service to translate. */
  delete(id: string): Promise<{ id: string }> {
    return this.prisma.assignmentTemplate.delete({
      where: { id },
      select: { id: true },
    });
  }
}

/** Converts validated blueprint data to Prisma's JSON input type. */
function toJsonInput(blueprint: AssignmentBlueprint): Prisma.InputJsonValue {
  return blueprint as Prisma.InputJsonValue;
}
