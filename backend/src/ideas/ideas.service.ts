import { Inject, Injectable, Logger } from '@nestjs/common';
import { requireJustification } from '../admin/admin.domain';
import { ideaStatusChangeAuditEntry } from '../audit/audit-entries';
import { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { Clock } from '../common/clock/clock';
import {
  BusinessRuleViolationError,
  ConflictError,
  ForbiddenError,
  ResourceNotFoundError,
} from '../common/errors/domain-errors';
import { EventsService } from '../events/events.service';
import type { RecordEventOutcome } from '../events/events.types';
import { TransactionRunner } from '../prisma/transaction';
import { ScoringService } from '../scoring/scoring.service';
import type { IdeaStatus } from '../scoring/scoring.types';
import { IDEAS_CONFIG, type ResolvedIdeasConfig } from './ideas.config';
import type { IdeaWithScoreEvent, MyIdea } from './ideas.types';
import { IdeaClassificationService } from './idea-classification.service';
import { IdeasRepository } from './ideas.repository';

export interface CreateIdeaCommand {
  /** Sempre o usuário autenticado (vem do token, nunca do body). */
  authorId: number;
  title: string;
  description: string;
}

export interface ChangeIdeaStatusCommand {
  ideaId: number;
  status: IdeaStatus;
  /** Obrigatória para ADMIN (auditoria); ignorada na auto-avaliação do autor. */
  justification?: string;
}

/** Ciclo de vida da ideia; cada etapa pontuável gera o evento na mesma transação. */
@Injectable()
export class IdeasService {
  private readonly logger = new Logger(IdeasService.name);

  constructor(
    private readonly transactions: TransactionRunner,
    private readonly ideas: IdeasRepository,
    private readonly events: EventsService,
    private readonly scoring: ScoringService,
    private readonly clock: Clock,
    private readonly classification: IdeaClassificationService,
    private readonly audit: AuditLogsRepository,
    @Inject(IDEAS_CONFIG) private readonly config: ResolvedIdeasConfig,
  ) {}

  /**
   * Cria a ideia (SUBMITTED, aiStatus PENDING) + IDEA_SUBMITTED na mesma
   * transação e agenda a classificação por IA após o commit.
   * @throws BusinessRuleViolationError (422) autor inexistente
   *         (AUTHOR_NOT_FOUND) ou ADMIN (ADMIN_NOT_SCORABLE: administradores
   *         não participam do ranking).
   */
  async create(command: CreateIdeaCommand): Promise<IdeaWithScoreEvent> {
    const now = this.clock.now();

    const { idea, outcome } = await this.transactions.run(async (tx) => {
      const role = await this.ideas.findUserRole(command.authorId, tx);
      if (role === null) {
        throw new BusinessRuleViolationError(
          'O autor informado não existe.',
          'AUTHOR_NOT_FOUND',
          { authorId: command.authorId },
        );
      }
      if (role === 'ADMIN') {
        throw new BusinessRuleViolationError(
          'Administradores não participam do ranking e não podem enviar ideias.',
          'ADMIN_NOT_SCORABLE',
          { userId: command.authorId },
        );
      }
      const created = await this.ideas.create(tx, {
        authorId: command.authorId,
        title: command.title,
        description: command.description,
        submittedAt: now,
      });
      const recorded = await this.events.recordAutomaticEvent(tx, {
        userId: created.authorId,
        ideaId: created.id,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: created.submittedAt,
      });
      return { idea: created, outcome: recorded };
    });

    this.logger.log({
      event: 'idea.created',
      ideaId: idea.id,
      authorId: idea.authorId,
      status: idea.status,
    });
    this.events.logOutcome(outcome, 'idea_created');
    // Depois do commit e fora da transação: a classificação por IA roda em
    // segundo plano e nunca afeta a criação (a resposta sai com PENDING).
    this.classification.enqueue(idea.id);
    return { idea, scoreEvent: outcome.event };
  }

  /**
   * Ideias do usuário, mais recentes primeiro, com os pontos obtidos por ideia
   * e as transições que ESTE usuário pode fazer agora (`allowedTransitions`,
   * vazio sem auto-avaliação, em status final ou para ADMIN).
   */
  async listMine(requester: AuthenticatedUser): Promise<MyIdea[]> {
    const rows = await this.ideas.findByAuthorWithPoints(requester.id);
    const canSelfReview = this.canSelfReview(requester);
    return rows.map((row) => ({
      ...row,
      allowedTransitions: canSelfReview
        ? [...this.scoring.allowedTransitions(row.status)]
        : [],
    }));
  }

  /**
   * Mudança de status (fluxo de avaliação):
   * - ADMIN: avalia qualquer ideia; `justification` obrigatória (10 a 1000
   *   após trim → 400 INVALID_JUSTIFICATION) e audit_logs IDEA_STATUS_CHANGE
   *   gravado na MESMA transação da mudança + evento + agregado.
   * - Autor USER: somente com IDEA_SELF_REVIEW=true (SIMULAÇÃO para a demo;
   *   senão 403 SELF_REVIEW_DISABLED). A justificativa, se enviada, é ignorada.
   * - Outro USER: 403 FORBIDDEN_IDEA.
   * @throws InvalidRequestError (400), ResourceNotFoundError (404),
   *         ForbiddenError (403), InvalidIdeaTransitionError (400),
   *         ConflictError (409).
   */
  async changeStatus(
    command: ChangeIdeaStatusCommand,
    requester: AuthenticatedUser,
  ): Promise<IdeaWithScoreEvent> {
    const isAdmin = requester.role === 'ADMIN';
    // Antes de abrir a transação: sem justificativa válida nada é lido/gravado.
    const justification = isAdmin
      ? requireJustification(command.justification)
      : null;
    const now = this.clock.now();

    const result = await this.transactions.run(async (tx) => {
      const current = await this.ideas.findById(command.ideaId, tx);
      if (!current) {
        throw new ResourceNotFoundError(
          'Ideia não encontrada.',
          'IDEA_NOT_FOUND',
          { ideaId: command.ideaId },
        );
      }
      if (!isAdmin) {
        this.assertCanSelfReview(current.authorId, current.id, requester);
      }

      const plan = this.scoring.planStatusChange(current, command.status, now);
      const updated = await this.ideas.updateStatusIfCurrent(
        tx,
        current.id,
        current.status,
        { status: plan.status, dates: plan.dates },
      );
      if (!updated) {
        throw new ConflictError(
          'O status da ideia foi alterado por outra operação. Recarregue e tente novamente.',
          'IDEA_STATUS_CONFLICT',
          { ideaId: current.id },
        );
      }

      let outcome: RecordEventOutcome | null = null;
      if (plan.eventType) {
        outcome = await this.events.recordAutomaticEvent(tx, {
          userId: updated.authorId,
          ideaId: updated.id,
          eventType: plan.eventType,
          occurredAt: plan.changedAt,
        });
      }

      let auditLogId: number | null = null;
      if (justification !== null) {
        const audit = await this.audit.create(
          tx,
          ideaStatusChangeAuditEntry({
            ideaId: updated.id,
            from: current.status,
            to: updated.status,
            authorId: updated.authorId,
            scoreEventId: outcome?.created ? outcome.event.id : null,
            actorId: requester.id,
            justification,
          }),
          now,
        );
        auditLogId = audit.id;
      }
      return {
        previousStatus: current.status,
        idea: updated,
        outcome,
        auditLogId,
      };
    });

    this.logger.log({
      event: 'idea.status_changed',
      ideaId: result.idea.id,
      authorId: result.idea.authorId,
      from: result.previousStatus,
      to: result.idea.status,
      changedBy: requester.id,
      auditLogId: result.auditLogId,
    });
    if (result.outcome) {
      this.events.logOutcome(result.outcome, 'idea_status_changed');
    }
    return { idea: result.idea, scoreEvent: result.outcome?.event ?? null };
  }

  /** Auto-avaliação (simulação) só para USER e só com IDEA_SELF_REVIEW=true. */
  private canSelfReview(requester: AuthenticatedUser): boolean {
    return this.config.selfReview && requester.role === 'USER';
  }

  /**
   * Quem não é ADMIN só altera a própria ideia (403 FORBIDDEN_IDEA) e só com
   * a auto-avaliação ligada (403 SELF_REVIEW_DISABLED).
   */
  private assertCanSelfReview(
    authorId: number,
    ideaId: number,
    requester: AuthenticatedUser,
  ): void {
    if (authorId !== requester.id) {
      throw new ForbiddenError(
        'Você só pode alterar o status das próprias ideias.',
        'FORBIDDEN_IDEA',
        { ideaId },
      );
    }
    if (!this.config.selfReview) {
      throw new ForbiddenError(
        'A auto-avaliação de ideias está desativada: somente um administrador pode alterar o status.',
        'SELF_REVIEW_DISABLED',
        { ideaId },
      );
    }
  }
}
