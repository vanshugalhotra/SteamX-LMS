/** Applies assignment-template rules and maps repository records to API responses. */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ContentStatus, UserType } from '../../generated/prisma/client.js';
import { assertPlatformStaff } from '../../auth/assert-platform-staff.js';
import { templateVisibility } from '../../access/template-visibility.js';
import { auditChanges, type AuditSnapshot } from '../../audit/audit-changes.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { isForeignKeyViolation, throwNotFoundOnMissing } from '../../common/errors/prisma-error.js';
import { paginate } from '../../common/pagination/paginate.js';
import type { PaginationResponseDto } from '../../common/pagination/pagination-response.dto.js';
import { CourseModulesService } from '../../curriculum/course-modules/course-modules.service.js';
import { CoursesService } from '../../curriculum/courses/courses.service.js';
import { LessonsService } from '../../curriculum/lessons/lessons.service.js';
import { readAssignmentBlueprint } from '../blueprint/assignment-blueprint.mapper.js';
import { auditBlueprintChanges } from '../blueprint/blueprint-audit.js';
import {
  assertPublishableBlueprint,
  parseAssignmentBlueprint,
} from '../blueprint/blueprint.validator.js';
import type {
  AssignmentTemplateListQueryDto,
  CreateAssignmentTemplateDto,
  UpdateAssignmentTemplateDto,
} from './dto/assignment-template-request.dto.js';
import type {
  AssignmentTemplateResponseDto,
  AssignmentTemplateSummaryDto,
} from './dto/assignment-template-response.dto.js';
import {
  toAssignmentTemplateResponse,
  toAssignmentTemplateSummary,
} from './assignment-templates.mapper.js';
import { AssignmentTemplatesRepository } from './assignment-templates.repository.js';

function templateSnapshot(template: {
  title: string;
  description: string | null;
  status: ContentStatus;
}): AuditSnapshot {
  return { title: template.title, description: template.description, status: template.status };
}

@Injectable()
export class AssignmentTemplatesService {
  constructor(
    private readonly templates: AssignmentTemplatesRepository,
    private readonly courses: CoursesService,
    private readonly modules: CourseModulesService,
    private readonly lessons: LessonsService,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AssignmentTemplatesService.name);
  }

  /** Creates a draft template after checking its course and optional anchor. */
  async create(
    actor: AuthContext,
    body: CreateAssignmentTemplateDto,
  ): Promise<AssignmentTemplateSummaryDto> {
    assertPlatformStaff(actor);
    const blueprint = parseAssignmentBlueprint(
      body.blueprint === undefined ? { items: [], rubric: null } : body.blueprint,
    );
    await this.assertCourseAndAnchor(actor, body.courseId, body.moduleId, body.lessonId);
    const template = await this.templates.create(body, actor.userId, blueprint);
    this.logger.info(
      { actorId: actor.userId, templateId: template.id },
      'Assignment template created',
    );
    await this.audit.record(actor, {
      action: 'assignment_template.created',
      target: { id: template.id, name: template.title },
      schoolId: null,
      changes: {
        ...auditChanges(null, templateSnapshot(template)),
        ...auditBlueprintChanges(null, blueprint),
      },
      details: { courseId: template.courseId },
    });
    return toAssignmentTemplateSummary(template);
  }

  /** Lists visible template summaries; blueprint answer keys are never included. */
  async findMany(
    actor: AuthContext,
    query: AssignmentTemplateListQueryDto,
  ): Promise<PaginationResponseDto<AssignmentTemplateSummaryDto>> {
    const { items, total } = await this.templates.findMany(query, templateVisibility(actor));
    const summaries = await this.withDeliveryCounts(actor, items.map(toAssignmentTemplateSummary));
    return paginate(summaries, query.page, query.limit, total);
  }

  /**
   * Returns a visible template with its full blueprint, answer keys included. Teachers get this
   * too: the client confirmed teachers may see answer keys of templates for their courses.
   * @throws NotFoundException when the template is missing or outside templateVisibility.
   */
  async findById(actor: AuthContext, id: string): Promise<AssignmentTemplateResponseDto> {
    const template = toAssignmentTemplateResponse(await this.requireTemplate(actor, id));
    const [response] = await this.withDeliveryCounts(actor, [template]);
    return response!;
  }

  /** Updates mutable fields and rechecks publish rules while the template is active. */
  async update(
    actor: AuthContext,
    id: string,
    body: UpdateAssignmentTemplateDto,
  ): Promise<AssignmentTemplateSummaryDto> {
    assertPlatformStaff(actor);
    if (Object.values(body).every((value) => value === undefined)) {
      throw new BadRequestException(API_ERROR.EMPTY_UPDATE);
    }
    const updatedBlueprint =
      body.blueprint === undefined ? undefined : parseAssignmentBlueprint(body.blueprint);
    const current = await this.requireTemplate(actor, id);
    if (current.status === ContentStatus.ARCHIVED) {
      throw new ConflictException(API_ERROR.ASSIGNMENT_TEMPLATE_ARCHIVED);
    }
    const blueprint = updatedBlueprint ?? readAssignmentBlueprint(current.blueprint);
    if (current.status === ContentStatus.ACTIVE) {
      assertPublishableBlueprint(blueprint);
    }
    const updated = await this.templates.update(id, current.status, body, updatedBlueprint);
    if (!updated) {
      throw await this.updatedTemplateConflict(actor, id);
    }
    this.logger.info({ actorId: actor.userId, templateId: id }, 'Assignment template updated');
    await this.audit.record(actor, {
      action: 'assignment_template.updated',
      target: { id: updated.id, name: updated.title },
      schoolId: null,
      changes: {
        ...auditChanges(templateSnapshot(current), templateSnapshot(updated)),
        ...auditBlueprintChanges(readAssignmentBlueprint(current.blueprint), blueprint),
      },
    });
    return toAssignmentTemplateSummary(updated);
  }

  /** Changes lifecycle status, checking publish rules whenever the target is active. */
  async updateStatus(
    actor: AuthContext,
    id: string,
    status: ContentStatus,
  ): Promise<AssignmentTemplateSummaryDto> {
    assertPlatformStaff(actor);
    const current = await this.requireTemplate(actor, id);
    if (current.status === status) {
      return toAssignmentTemplateSummary(current);
    }
    if (status === ContentStatus.DRAFT) {
      throw new ConflictException(API_ERROR.ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION);
    }
    if (status === ContentStatus.ACTIVE) {
      assertPublishableBlueprint(readAssignmentBlueprint(current.blueprint));
    }
    const updated = await this.templates.updateStatus(current, status);
    if (!updated) {
      throw await this.updatedTemplateConflict(actor, id);
    }
    this.logger.info(
      { actorId: actor.userId, templateId: id, oldStatus: current.status, newStatus: status },
      'Assignment template status changed',
    );
    await this.audit.record(actor, {
      action: 'assignment_template.status_changed',
      target: { id: updated.id, name: updated.title },
      schoolId: null,
      changes: auditChanges({ status: current.status }, { status }),
    });
    return toAssignmentTemplateSummary(updated);
  }

  /** Deletes an unused template and translates references or missing IDs to API errors. */
  async delete(actor: AuthContext, id: string): Promise<void> {
    assertPlatformStaff(actor);
    try {
      const deleted = await this.templates.delete(id);
      this.logger.info(
        { actorId: actor.userId, templateId: deleted.id },
        'Assignment template deleted',
      );
      await this.audit.record(actor, {
        action: 'assignment_template.deleted',
        target: { id: deleted.id, name: deleted.title },
        schoolId: null,
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException(API_ERROR.RESOURCE_IN_USE);
      }
      throwNotFoundOnMissing(error);
      throw error;
    }
  }

  /** Ensures the course exists, is not archived, and owns any selected anchor. */
  private async assertCourseAndAnchor(
    actor: AuthContext,
    courseId: string,
    moduleId?: string,
    lessonId?: string,
  ): Promise<void> {
    const course = await this.courses.findById(actor, courseId);
    if (course.status === ContentStatus.ARCHIVED) {
      throw new ConflictException(API_ERROR.ASSIGNMENT_TEMPLATE_COURSE_ARCHIVED);
    }
    if (moduleId !== undefined) {
      const module = await this.modules.findById(actor, moduleId);
      if (module.courseId !== courseId) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
    }

    if (lessonId !== undefined) {
      const lesson = await this.lessons.findById(actor, lessonId);
      if (lesson.courseId !== courseId) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }
    }
  }

  /** Adds delivery counts for admins only; teachers must not see usage by other schools. */
  private async withDeliveryCounts<T extends AssignmentTemplateSummaryDto>(
    actor: AuthContext,
    templates: T[],
  ): Promise<T[]> {
    if (actor.userType !== UserType.PLATFORM_STAFF) {
      return templates;
    }
    const counts = await this.templates.countDeliveries(templates.map(({ id }) => id));
    return templates.map((template) => ({
      ...template,
      deliveryCount: counts.get(template.id) ?? 0,
    }));
  }

  /** Loads a visible template or returns the standard not-found response. */
  private async requireTemplate(actor: AuthContext, id: string) {
    const template = await this.templates.findById(id, templateVisibility(actor));
    if (!template) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return template;
  }

  /** Resolves a failed compare-and-set as a missing record or transition conflict. */
  private async updatedTemplateConflict(
    actor: AuthContext,
    id: string,
  ): Promise<ConflictException | NotFoundException> {
    const latest = await this.templates.findById(id, templateVisibility(actor));
    return latest
      ? new ConflictException(API_ERROR.ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION)
      : new NotFoundException(API_ERROR.NOT_FOUND);
  }
}
