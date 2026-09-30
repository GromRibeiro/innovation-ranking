import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { MAX_PAGE, MAX_PAGE_SIZE } from './pagination';

/** `?page=&pageSize=` (padrões 1 e 20; pageSize até 100). */
export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page deve ser um número inteiro.' })
  @Min(1, { message: `page deve estar entre 1 e ${MAX_PAGE}.` })
  @Max(MAX_PAGE, { message: `page deve estar entre 1 e ${MAX_PAGE}.` })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize deve ser um número inteiro.' })
  @Min(1, { message: `pageSize deve estar entre 1 e ${MAX_PAGE_SIZE}.` })
  @Max(MAX_PAGE_SIZE, {
    message: `pageSize deve estar entre 1 e ${MAX_PAGE_SIZE}.`,
  })
  pageSize?: number;
}
