import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { MAX_INT4 } from '../validation/validation.constants';

/**
 * Converte um parâmetro de rota em id inteiro positivo (int4). Rejeita com 400
 * valores não numéricos, decimais, zero/negativos e acima do limite do banco
 * (evita erro 500 do driver com ids fora do intervalo).
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    const id = /^\d+$/.test(value) ? Number(value) : Number.NaN;
    if (!Number.isSafeInteger(id) || id < 1 || id > MAX_INT4) {
      throw new BadRequestException({
        message: 'O id informado deve ser um número inteiro positivo.',
        code: 'INVALID_ID',
      });
    }
    return id;
  }
}
