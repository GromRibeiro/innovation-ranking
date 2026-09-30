import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import {
  MAX_RANKING_LIMIT,
  MAX_RANKING_YEAR,
  MIN_RANKING_YEAR,
  RANKING_PERIOD_TYPES,
  type RankingPeriodType,
} from '../ranking.types';

/**
 * Filtro de período (ranking e insights). A coerência entre os campos é
 * validada no domínio (resolveRankingPeriod).
 */
export class RankingPeriodQueryDto {
  @IsOptional()
  @IsIn(RANKING_PERIOD_TYPES, {
    message: `period deve ser um de: ${RANKING_PERIOD_TYPES.join(', ')}.`,
  })
  period?: RankingPeriodType;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'year deve ser um número inteiro.' })
  @Min(MIN_RANKING_YEAR, {
    message: `year deve estar entre ${MIN_RANKING_YEAR} e ${MAX_RANKING_YEAR}.`,
  })
  @Max(MAX_RANKING_YEAR, {
    message: `year deve estar entre ${MIN_RANKING_YEAR} e ${MAX_RANKING_YEAR}.`,
  })
  year?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'month deve ser um número inteiro.' })
  @Min(1, { message: 'month deve estar entre 1 e 12.' })
  @Max(12, { message: 'month deve estar entre 1 e 12.' })
  month?: number;
}

/** Query string do ranking: período + limit. */
export class RankingQueryDto extends RankingPeriodQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit deve ser um número inteiro.' })
  @Min(1, { message: `limit deve estar entre 1 e ${MAX_RANKING_LIMIT}.` })
  @Max(MAX_RANKING_LIMIT, {
    message: `limit deve estar entre 1 e ${MAX_RANKING_LIMIT}.`,
  })
  limit?: number;
}
