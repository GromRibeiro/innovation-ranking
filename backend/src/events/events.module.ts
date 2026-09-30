import { Module } from '@nestjs/common';
import { ScoringModule } from '../scoring/scoring.module';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { ScoreEventsRepository } from './score-events.repository';

@Module({
  imports: [ScoringModule],
  controllers: [EventsController],
  providers: [EventsService, ScoreEventsRepository],
  exports: [EventsService, ScoreEventsRepository],
})
export class EventsModule {}
