import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RankingInsightsRepository } from './ranking-insights.repository';
import { RankingInsightsService } from './ranking-insights.service';
import { RankingController } from './ranking.controller';
import { RankingRepository } from './ranking.repository';
import { RankingService } from './ranking.service';

@Module({
  imports: [AiModule],
  controllers: [RankingController],
  providers: [
    RankingService,
    RankingRepository,
    RankingInsightsService,
    RankingInsightsRepository,
  ],
})
export class RankingModule {}
