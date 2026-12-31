import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { SchoolsModule } from '../schools/schools.module.js';
import { ClassSectionsController } from './class-sections.controller.js';
import { ClassSectionsRepository } from './class-sections.repository.js';
import { ClassSectionsService } from './class-sections.service.js';

/** Wires class-section routes and persistence; exports the service for user workflows. */
@Module({
  imports: [PrismaModule, AuditModule, SchoolsModule],
  controllers: [ClassSectionsController],
  providers: [ClassSectionsRepository, ClassSectionsService],
  exports: [ClassSectionsService],
})
export class ClassSectionsModule {}
