import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CreateEventDto } from './dto/create-event.dto';
import type { RecordEventOutcome } from './events.types';
import { EventsService } from './events.service';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  /**
   * Endpoint simulado de ações de usuários (eventos automáticos).
   * 201 quando o evento é gravado; 200 com o evento já existente quando
   * `(ideaId, eventType)` se repete (idempotente, nenhum ponto a mais).
   */
  @Post()
  async create(
    @Body() dto: CreateEventDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RecordEventOutcome> {
    const outcome = await this.eventsService.register({
      ideaId: dto.ideaId,
      eventType: dto.eventType,
      occurredAt: dto.occurredAt,
    });
    res.status(outcome.created ? HttpStatus.CREATED : HttpStatus.OK);
    return outcome;
  }
}
