import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiModule } from '../ai/ai.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { EventsModule } from '../events/events.module';
import { ScoringModule } from '../scoring/scoring.module';
import { IdeaClassificationService } from './idea-classification.service';
import {
  IDEAS_CONFIG,
  resolveIdeasConfig,
  type ResolvedIdeasConfig,
} from './ideas.config';
import { IdeasController } from './ideas.controller';
import { IdeasRepository } from './ideas.repository';
import { IdeasService } from './ideas.service';

@Module({
  imports: [AuthModule, AuditModule, ScoringModule, EventsModule, AiModule],
  controllers: [IdeasController],
  providers: [
    IdeasService,
    IdeasRepository,
    IdeaClassificationService,
    {
      provide: IDEAS_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService): ResolvedIdeasConfig => {
        const logger = new Logger('IdeasModule');
        const resolved = resolveIdeasConfig(
          { selfReview: config.get<string>('IDEA_SELF_REVIEW') },
          (message) => logger.warn({ event: 'ideas.config', message }),
        );
        logger.log({
          event: 'ideas.config',
          selfReview: resolved.selfReview,
        });
        return resolved;
      },
    },
  ],
})
export class IdeasModule {}
