import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
  NotEquals,
} from 'class-validator';
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  type AuditAction,
  type AuditTargetType,
} from '../../audit/audit.types';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { MAX_INT4 } from '../../common/validation/validation.constants';
import {
  MAX_ADJUSTMENT_POINTS,
  MAX_RULE_POINTS,
} from '../../scoring/scoring.types';
import { IsJustification } from './justification.decorator';

export class AdjustScoreDto {
  @IsInt({ message: 'points deve ser um número inteiro.' })
  @NotEquals(0, { message: 'points deve ser diferente de zero.' })
  @Min(-MAX_ADJUSTMENT_POINTS, {
    message: `points deve estar entre -${MAX_ADJUSTMENT_POINTS} e ${MAX_ADJUSTMENT_POINTS}.`,
  })
  @Max(MAX_ADJUSTMENT_POINTS, {
    message: `points deve estar entre -${MAX_ADJUSTMENT_POINTS} e ${MAX_ADJUSTMENT_POINTS}.`,
  })
  points: number;

  @IsJustification()
  justification: string;
}

export class RevertEventDto {
  @IsJustification()
  justification: string;
}

export class UpdateScoringRuleDto {
  @IsInt({ message: 'points deve ser um número inteiro.' })
  @Min(0, { message: `points deve estar entre 0 e ${MAX_RULE_POINTS}.` })
  @Max(MAX_RULE_POINTS, {
    message: `points deve estar entre 0 e ${MAX_RULE_POINTS}.`,
  })
  points: number;

  @IsJustification()
  justification: string;
}

export class AuditLogsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(AUDIT_ACTIONS, {
    message: `action deve ser um de: ${AUDIT_ACTIONS.join(', ')}.`,
  })
  action?: AuditAction;

  @IsOptional()
  @IsIn(AUDIT_TARGET_TYPES, {
    message: `targetType deve ser um de: ${AUDIT_TARGET_TYPES.join(', ')}.`,
  })
  targetType?: AuditTargetType;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'targetId deve ser um número inteiro.' })
  @Min(1, { message: 'targetId deve ser maior que zero.' })
  @Max(MAX_INT4, { message: 'targetId fora do intervalo permitido.' })
  targetId?: number;

  /** Início do intervalo (inclusivo), ISO 8601. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'from deve ser uma data ISO 8601 válida.' })
  from?: Date;

  /** Fim do intervalo (exclusivo), ISO 8601. */
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'to deve ser uma data ISO 8601 válida.' })
  to?: Date;
}

/** `GET /admin/users?search=&page=&pageSize=`. */
export class AdminUsersQueryDto extends PaginationQueryDto {
  /** Trecho de nome, e-mail ou departamento; vazio lista todos. */
  @IsOptional()
  @IsString({ message: 'search deve ser um texto.' })
  @MaxLength(100, { message: 'search deve ter no máximo 100 caracteres.' })
  search?: string;
}
