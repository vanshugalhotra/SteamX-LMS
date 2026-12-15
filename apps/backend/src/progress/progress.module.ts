import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { ProgressController } from './progress.controller.js';
import { ProgressRepository } from './progress.repository.js';
import { ProgressService } from './progress.service.js';

@Module({
  imports: [AccessModule, PrismaModule],
  controllers: [ProgressController],
  providers: [ProgressRepository, ProgressService],
})
export class ProgressModule {}
