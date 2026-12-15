/** Actor-vs-record scope rules. Feature modules import this; it imports no feature module. */
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { CourseAccessService } from './course-access.service.js';
import { DeliveryAccessService } from './delivery-access.service.js';

@Module({
  imports: [PrismaModule],
  providers: [CourseAccessService, DeliveryAccessService],
  exports: [CourseAccessService, DeliveryAccessService],
})
export class AccessModule {}
