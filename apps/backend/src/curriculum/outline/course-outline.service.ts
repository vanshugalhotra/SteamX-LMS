import { Injectable, NotFoundException } from '@nestjs/common';
import { API_ERROR } from '../../common/errors/api-errors.js';
import type { AuthContext } from '../../auth/types/auth-context.js';
import { assertPlatformStaff } from '../../auth/assert-platform-staff.js';
import type { CourseOutlineResponseDto } from './dto/course-outline-response.dto.js';
import { toCourseOutlineResponse } from './course-outline.mapper.js';
import { CourseOutlineRepository } from './course-outline.repository.js';

/** Restricts the global outline read model to platform staff. */
@Injectable()
export class CourseOutlineService {
  /** Injects the repository used by the outline read model. */
  constructor(private readonly outlines: CourseOutlineRepository) {}

  /** Returns every module and lesson without status or audience filtering, or throws 404. */
  async findByCourseId(actor: AuthContext, id: string): Promise<CourseOutlineResponseDto> {
    assertPlatformStaff(actor);
    const [course, counts] = await Promise.all([
      this.outlines.findByCourseId(id),
      this.outlines.findLessonCounts(id),
    ]);
    if (!course) {
      throw new NotFoundException(API_ERROR.NOT_FOUND);
    }
    return toCourseOutlineResponse(course, counts);
  }
}
