/** Record-state rules (is this usable right now?), independent of who asks. Imports no feature module and nothing from src/access. */
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CourseEntitlementService } from './course-entitlement.service.js';
import { DeliveryEntitlementService } from './delivery-entitlement.service.js';

@Module({
  imports: [PrismaModule],
  providers: [CourseEntitlementService, DeliveryEntitlementService],
  exports: [CourseEntitlementService, DeliveryEntitlementService],
})
export class EntitlementModule {}
