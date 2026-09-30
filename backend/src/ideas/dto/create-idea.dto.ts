import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Body de `POST /ideas`. O autor é SEMPRE o usuário do token (JWT); enviar
 * `authorId` (ou qualquer campo extra) resulta em 400 (forbidNonWhitelisted).
 */
export class CreateIdeaDto {
  @Transform(trim)
  @IsString({ message: 'title deve ser um texto.' })
  @Length(3, 200, { message: 'title deve ter entre 3 e 200 caracteres.' })
  title: string;

  @Transform(trim)
  @IsString({ message: 'description deve ser um texto.' })
  @Length(10, 5000, {
    message: 'description deve ter entre 10 e 5000 caracteres.',
  })
  description: string;
}
