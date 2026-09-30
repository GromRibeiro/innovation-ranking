import { Module } from '@nestjs/common';
import { ScoringRulesRepository } from './scoring-rules.repository';
import { ScoringService } from './scoring.service';

@Module({
  providers: [ScoringService, ScoringRulesRepository],
  exports: [ScoringService, ScoringRulesRepository],
})
export class ScoringModule {}
