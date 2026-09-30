import { Type } from 'class-transformer';
import { IsDate, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  AUTOMATIC_EVENT_TYPES,
  type AutomaticEventType,
} from '../../scoring/scoring.types';
import { MAX_INT4 } from '../../common/validation/validation.constants';

export class CreateEventDto {
  @IsInt({ message: 'ideaId deve ser um número inteiro.' })
  @Min(1, { message: 'ideaId deve ser maior que zero.' })
  @Max(MAX_INT4, { message: 'ideaId fora do intervalo permitido.' })
  ideaId: number;

  @IsIn(AUTOMATIC_EVENT_TYPES, {
    message: `eventType deve ser um de: ${AUTOMATIC_EVENT_TYPES.join(', ')}. Ajustes e estornos são feitos pela área administrativa.`,
  })
  eventType: AutomaticEventType;

  /** Opcional; padrão = data em que a ideia chegou à etapa do evento. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'occurredAt deve ser uma data ISO 8601 válida.' })
  occurredAt?: Date;
}
