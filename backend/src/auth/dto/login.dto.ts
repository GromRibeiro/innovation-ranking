import { IsInt, Max, Min } from 'class-validator';
import { MAX_INT4 } from '../../common/validation/validation.constants';

/** Login MOCK: apenas o id de um usuário do seed (sem senha). */
export class LoginDto {
  @IsInt({ message: 'userId deve ser um número inteiro.' })
  @Min(1, { message: 'userId deve ser maior que zero.' })
  @Max(MAX_INT4, { message: 'userId fora do intervalo permitido.' })
  userId: number;
}
