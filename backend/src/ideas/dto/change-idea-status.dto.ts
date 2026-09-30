import { IsIn, IsOptional } from 'class-validator';
import { IsJustification } from '../../admin/dto/justification.decorator';
import { IDEA_STATUSES, type IdeaStatus } from '../../scoring/scoring.types';

export class ChangeIdeaStatusDto {
  /**
   * Status de destino. Qualquer valor do enum passa na validação de formato;
   * a validade da TRANSIÇÃO é decidida pelo ScoringService (400 se inválida).
   */
  @IsIn(IDEA_STATUSES, {
    message: `status deve ser um de: ${IDEA_STATUSES.join(', ')}.`,
  })
  status: IdeaStatus;

  /**
   * Obrigatória (10 a 1000 caracteres após trim) quando quem pede é ADMIN: a
   * mudança é uma ação administrativa e vai para audit_logs. Na auto-avaliação
   * do autor (IDEA_SELF_REVIEW=true) é opcional e ignorada. Se enviada, é
   * sempre validada (400 VALIDATION_ERROR quando curta/longa).
   */
  @IsOptional()
  @IsJustification()
  justification?: string;
}
