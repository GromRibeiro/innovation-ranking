import { Injectable } from '@nestjs/common';

/**
 * Fonte de "agora" injetável: os services não chamam `new Date()` direto,
 * o que torna datas determinísticas nos testes.
 */
export abstract class Clock {
  abstract now(): Date;
}

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
