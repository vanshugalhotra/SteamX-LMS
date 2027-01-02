/** Creates delivery assignment copies from active, same-course templates. */
import { Injectable, NotFoundException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { ContentStatus } from '../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { templateVisibility } from '../../access/template-visibility.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { throwConflictOnDuplicate } from '../../common/errors/prisma-error.js';
import { readAssignmentBlueprint } from '../blueprint/assignment-blueprint.mapper.js';
import { AssignmentTemplatesRepository } from '../assignment-templates/assignment-templates.repository.js';
import { parseAssignmentBlueprint } from '../blueprint/blueprint.validator.js';
import { assignmentAuditChanges } from './assignment-audit.js';
import { DeliveryAssignmentAccessService } from './delivery-assignment-access.service.js';
import type { CreateDeliveryAssignmentFromTemplateDto } from '../dto/delivery-assignment-request.dto.js';
import { toDeliveryAssignmentDetailResponse } from './delivery-assignment-response.js';
import type { DeliveryAssignmentResponseDto } from '../dto/delivery-assignment-response.dto.js';
import { DeliveryAssignmentsRepository } from './delivery-assignments.repository.js';
import { mergeTemplateRubric } from '../assignment-templates/template-rubric.js';

/** Applies the fixed-shape template-copy rules and translates the copy unique index. */
@Injectable()
export class AssignmentTemplateCopyService {
  constructor(
    private readonly access: DeliveryAssignmentAccessService,
    private readonly assignments: DeliveryAssignmentsRepository,
    private readonly templates: AssignmentTemplatesRepository,
    private readonly audit: AuditService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AssignmentTemplateCopyService.name);
  }

  /** Copies an ACTIVE same-course template, applying only its supported metadata overrides. */
  async create(
    actor: AuthContext,
    deliveryId: string,
    body: CreateDeliveryAssignmentFromTemplateDto,
  ): Promise<DeliveryAssignmentResponseDto> {
    const delivery = await this.access.loadForWrite(actor, deliveryId);
    const template = await this.templates.findById(body.templateId, templateVisibility(actor));
    // Copy rules beyond actor scope: the template must be ACTIVE and match this delivery's course.
    if (
      !template ||
      template.status !== ContentStatus.ACTIVE ||
      template.courseId !== delivery.courseId
    ) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }

    let blueprint = mergeTemplateRubric(readAssignmentBlueprint(template.blueprint), body.rubric);
    blueprint = parseAssignmentBlueprint({
      ...blueprint,
      allowResubmission: body.allowResubmission ?? blueprint.allowResubmission,
    });
    try {
      const assignment = await this.assignments.create({
        schoolId: delivery.schoolId,
        deliveryId: delivery.id,
        courseId: delivery.courseId,
        moduleId: template.moduleId,
        lessonId: template.lessonId,
        title: body.title ?? template.title,
        description: body.description === undefined ? template.description : body.description,
        dueAt: body.dueAt ? new Date(body.dueAt) : null,
        createdById: actor.userId,
        blueprint,
        sourceTemplateId: template.id,
      });
      this.logger.info(
        { actorId: actor.userId, deliveryId, assignmentId: assignment.id, templateId: template.id },
        'Delivery assignment copied from template',
      );
      await this.audit.record(actor, {
        action: 'assignment.created',
        target: { id: assignment.id, name: assignment.title },
        schoolId: delivery.schoolId,
        changes: assignmentAuditChanges(null, assignment),
        details: {
          delivery: { id: delivery.id, name: delivery.name },
          template: { id: template.id, title: template.title },
        },
      });
      return toDeliveryAssignmentDetailResponse(this.assignments, assignment);
    } catch (error) {
      throwConflictOnDuplicate(error, API_ERROR.TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY);
      throw error;
    }
  }
}
