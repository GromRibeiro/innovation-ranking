import { Injectable, Logger } from '@nestjs/common';
import { scoringRuleAuditEntry } from '../audit/audit-entries';
import { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Clock } from '../common/clock/clock';
import { ResourceNotFoundError } from '../common/errors/domain-errors';
import { TransactionRunner } from '../prisma/transaction';
import { ScoringRulesRepository } from '../scoring/scoring-rules.repository';
import { ScoringService } from '../scoring/scoring.service';
import type { ScoringRuleDetails } from '../scoring/scoring.types';
import { requireJustification } from './admin.domain';
import type {
  ScoringRuleUpdateResult,
  UpdateScoringRuleCommand,
} from './admin.types';

/**
 * Pesos configuráveis. Alterar um peso vale apenas para eventos FUTUROS:
 * score_events.points guarda o snapshot e nada é recalculado.
 */
@Injectable()
export class AdminScoringRulesService {
  private readonly logger = new Logger(AdminScoringRulesService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly rules: ScoringRulesRepository,
    private readonly audit: AuditLogsRepository,
    private readonly scoring: ScoringService,
    private readonly clock: Clock,
  ) {}

  list(): Promise<ScoringRuleDetails[]> {
    return this.rules.findAllDetailed();
  }

  /**
   * Altera o peso de um tipo de evento automático, com auditoria
   * SCORING_RULE_UPDATE (valor anterior e novo) na mesma transação.
   * Peso igual ao vigente: nada é gravado (changed = false).
   * @throws ResourceNotFoundError (404) quando a regra não existe;
   *         BusinessRuleViolationError (422) com peso inválido.
   */
  async update(
    command: UpdateScoringRuleCommand,
    actor: AuthenticatedUser,
  ): Promise<ScoringRuleUpdateResult> {
    const justification = requireJustification(command.justification);
    const points = this.scoring.validateRulePoints(command.points);
    const now = this.clock.now();

    const result = await this.transactions.run(async (tx) => {
      const current = await this.rules.lockByEventType(tx, command.eventType);
      if (!current) {
        throw new ResourceNotFoundError(
          'Regra de pontuação não encontrada.',
          'SCORING_RULE_NOT_FOUND',
          { eventType: command.eventType },
        );
      }
      if (current.points === points) {
        const rule = await this.rules.findDetailedById(current.id, tx);
        return {
          rule: rule as ScoringRuleDetails,
          previousPoints: current.points,
          changed: false,
          auditLogId: null,
        };
      }
      const rule = await this.rules.updatePoints(tx, {
        id: current.id,
        points,
        updatedById: actor.id,
        updatedAt: now,
      });
      const auditLog = await this.audit.create(
        tx,
        scoringRuleAuditEntry({
          ruleId: current.id,
          eventType: current.eventType,
          previousPoints: current.points,
          newPoints: points,
          actorId: actor.id,
          justification,
        }),
        now,
      );
      return {
        rule,
        previousPoints: current.points,
        changed: true,
        auditLogId: auditLog.id,
      };
    });

    this.logger.log({
      event: result.changed
        ? 'admin.scoring_rule_updated'
        : 'admin.scoring_rule_unchanged',
      actorId: actor.id,
      ruleId: result.rule.id,
      eventType: result.rule.eventType,
      previousPoints: result.previousPoints,
      newPoints: result.rule.points,
      auditLogId: result.auditLogId,
    });
    return result;
  }
}
