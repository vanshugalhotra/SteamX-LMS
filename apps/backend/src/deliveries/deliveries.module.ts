import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { EntitlementModule } from '../entitlement/entitlement.module.js';
import { SchoolsModule } from '../schools/schools.module.js';
import { DeliveriesController } from './deliveries.controller.js';
import { DeliveriesRepository } from './deliveries.repository.js';
import { DeliveriesService } from './deliveries.service.js';
import { DeliveryTeachersController } from './delivery-teachers/delivery-teachers.controller.js';
import { DeliveryTeachersRepository } from './delivery-teachers/delivery-teachers.repository.js';
import { DeliveryTeachersService } from './delivery-teachers/delivery-teachers.service.js';
import { DeliveryEnrollmentsController } from './enrollments/delivery-enrollments.controller.js';
import { DeliveryEnrollmentsRepository } from './enrollments/delivery-enrollments.repository.js';
import { DeliveryEnrollmentsService } from './enrollments/delivery-enrollments.service.js';
import { DeliveryReleasesController } from './delivery-releases/delivery-releases.controller.js';
import { DeliveryReleasesRepository } from './delivery-releases/delivery-releases.repository.js';
import { DeliveryReleasesService } from './delivery-releases/delivery-releases.service.js';
import { DeliveryTeachingsController } from './delivery-teachings/delivery-teachings.controller.js';
import { DeliveryTeachingsRepository } from './delivery-teachings/delivery-teachings.repository.js';
import { DeliveryTeachingsService } from './delivery-teachings/delivery-teachings.service.js';

@Module({
  imports: [PrismaModule, AuditModule, AccessModule, EntitlementModule, SchoolsModule],
  controllers: [
    DeliveriesController,
    DeliveryTeachersController,
    DeliveryEnrollmentsController,
    DeliveryReleasesController,
    DeliveryTeachingsController,
  ],
  providers: [
    DeliveriesRepository,
    DeliveriesService,
    DeliveryTeachersRepository,
    DeliveryTeachersService,
    DeliveryEnrollmentsRepository,
    DeliveryEnrollmentsService,
    DeliveryReleasesRepository,
    DeliveryReleasesService,
    DeliveryTeachingsRepository,
    DeliveryTeachingsService,
  ],
})
export class DeliveriesModule {}
