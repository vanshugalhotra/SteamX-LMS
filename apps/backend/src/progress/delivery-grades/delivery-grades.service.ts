import { Injectable } from '@nestjs/common';
import { DeliveryAccessService } from '../../access/delivery-access.service.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { paginate } from '../../common/pagination/paginate.js';
import type { DeliveryGradesQueryDto } from './dto/delivery-grades-query.dto.js';
import type { DeliveryGradesResponseDto } from './dto/delivery-grades-response.dto.js';
import { toDeliveryGrades } from './delivery-grades.mapper.js';
import { DeliveryGradesRepository } from './delivery-grades.repository.js';

@Injectable()
export class DeliveryGradesService {
  constructor(
    private readonly deliveryAccess: DeliveryAccessService,
    private readonly grades: DeliveryGradesRepository,
  ) {}

  /**
   * Returns one page of students with their grades, and averages over all of them. Every page reads
   * the whole delivery: the averages need it, and a delivery holds at most a few classes.
   */
  async findGrades(
    actor: AuthContext,
    deliveryId: string,
    { page, limit, classSectionId }: DeliveryGradesQueryDto,
  ): Promise<DeliveryGradesResponseDto> {
    const { id, schoolId } = await this.deliveryAccess.load(actor, deliveryId);
    const [students, assignments, submissions] = await Promise.all([
      this.grades.findStudents(id, schoolId, classSectionId),
      this.grades.findAssignments(id),
      this.grades.findSubmissions(id, schoolId, classSectionId),
    ]);
    const { items, ...summary } = toDeliveryGrades(students, assignments, submissions, new Date());
    const pageItems = items.slice((page - 1) * limit, page * limit);
    return { ...paginate(pageItems, page, limit, items.length), ...summary };
  }
}
