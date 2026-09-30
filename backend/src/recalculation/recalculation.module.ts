import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CommonModule } from '../common/common.module';
import { PrismaModule } from '../prisma/prisma.module';
import { RecalculationRepository } from './recalculation.repository';
import { RecalculationService } from './recalculation.service';

/**
 * Módulo autônomo do comando `scores:recalculate` (não sobe HTTP nem os
 * demais módulos da API).
 */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), CommonModule, PrismaModule],
  providers: [RecalculationService, RecalculationRepository],
  exports: [RecalculationService],
})
export class RecalculationModule {}
