import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module.js';
import { AuthGuard } from './auth/guards/auth.guard.js';
import { OriginGuard } from './auth/guards/origin.guard.js';
import { PermissionGuard } from './auth/guards/permission.guard.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { validateEnv } from './config/env.schema.js';
import { HealthModule } from './health/health.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { SchoolsModule } from './schools/schools.module.js';
import { ClassSectionsModule } from './class-sections/class-sections.module.js';
import { CurriculumModule } from './curriculum/curriculum.module.js';
import { UsersModule } from './users/users.module.js';
import { StorageModule } from './storage/storage.module.js';
import { AssetsModule } from './assets/assets.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { DeliveriesModule } from './deliveries/deliveries.module.js';
import { LearningModule } from './learning/learning.module.js';
import { AssignmentsModule } from './assignments/assignments.module.js';
import { ProgressModule } from './progress/progress.module.js';
import { SchoolReportModule } from './school-report/school-report.module.js';
import { AuditModule } from './audit/audit.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { ThrottlingModule } from './throttling/throttling.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    AuthModule,
    ThrottlingModule,
    LoggingModule,
    HealthModule,
    SchoolsModule,
    ClassSectionsModule,
    CurriculumModule,
    UsersModule,
    StorageModule,
    AssetsModule,
    SubscriptionsModule,
    DeliveriesModule,
    LearningModule,
    AssignmentsModule,
    ProgressModule,
    DashboardModule,
    SchoolReportModule,
    AuditModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useExisting: PermissionGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
