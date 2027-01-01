import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { DeliveryGradesController } from './delivery-grades/delivery-grades.controller.js';
import { DeliveryGradesRepository } from './delivery-grades/delivery-grades.repository.js';
import { DeliveryGradesService } from './delivery-grades/delivery-grades.service.js';
import { ProgressController } from './progress.controller.js';
import { ProgressRepository } from './progress.repository.js';
import { ProgressService } from './progress.service.js';

@Module({
  imports: [AccessModule, PrismaModule],
  controllers: [ProgressController, DeliveryGradesController],
  providers: [ProgressRepository, ProgressService, DeliveryGradesRepository, DeliveryGradesService],
})
export class ProgressModule {}
