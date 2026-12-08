import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module.js';
import { CurriculumModule } from '../curriculum/curriculum.module.js';
import { DeliveriesModule } from '../deliveries/deliveries.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { LearningAccessRepository } from './learning-access.repository.js';
import { LearningAccessService } from './learning-access.service.js';
import { LearningController } from './learning.controller.js';
import { LearningService } from './learning.service.js';
import { StudentAssignmentGradesController } from './assignments/student-assignments/student-assignment-grades.controller.js';
import { StudentAssignmentsController } from './assignments/student-assignments/student-assignments.controller.js';
import { StudentAssignmentsRepository } from './assignments/student-assignments/student-assignments.repository.js';
import { StudentAssignmentsService } from './assignments/student-assignments/student-assignments.service.js';
import { StudentSubmissionsController } from './assignments/submissions/student-submissions.controller.js';
import { StudentSubmissionsRepository } from './assignments/submissions/student-submissions.repository.js';
import { StudentSubmissionsService } from './assignments/submissions/student-submissions.service.js';

@Module({
  imports: [
    PrismaModule,
    SubscriptionsModule,
    DeliveriesModule,
    CurriculumModule,
    AssetsModule,
    StorageModule,
  ],
  controllers: [
    LearningController,
    StudentAssignmentsController,
    StudentAssignmentGradesController,
    StudentSubmissionsController,
  ],
  providers: [
    LearningAccessRepository,
    LearningAccessService,
    LearningService,
    StudentAssignmentsService,
    StudentAssignmentsRepository,
    StudentSubmissionsRepository,
    StudentSubmissionsService,
  ],
  exports: [LearningAccessService],
})
export class LearningModule {}
