import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import {
  AUTOMATIC_EVENT_TYPES,
  type AutomaticEventType,
} from '../scoring/scoring.types';

/** Valida o tipo de evento de uma regra na rota (somente tipos automáticos). */
@Injectable()
export class ParseAutomaticEventTypePipe implements PipeTransform<
  string,
  AutomaticEventType
> {
  transform(value: string): AutomaticEventType {
    if ((AUTOMATIC_EVENT_TYPES as readonly string[]).includes(value)) {
      return value as AutomaticEventType;
    }
    throw new BadRequestException({
      message: `eventType deve ser um de: ${AUTOMATIC_EVENT_TYPES.join(', ')}.`,
      code: 'INVALID_EVENT_TYPE',
    });
  }
}
