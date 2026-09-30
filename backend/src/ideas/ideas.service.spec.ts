import { Logger } from '@nestjs/common';
import type { Clock } from '../common/clock/clock';
import {
  BusinessRuleViolationError,
  ConflictError,
  ForbiddenError,
  InvalidIdeaTransitionError,
  InvalidRequestError,
  ResourceNotFoundError,
} from '../common/errors/domain-errors';
import type { EventsService } from '../events/events.service';
import type {
  RecordEventOutcome,
  ScoreEventRecord,
} from '../events/events.types';
import type {
  TransactionContext,
  TransactionRunner,
} from '../prisma/transaction';
import { ScoringService } from '../scoring/scoring.service';
import { resolveAiConfig } from '../ai/ai.config';
import type { AiProvider } from '../ai/ai.types';
import { IdeaClassificationService } from './idea-classification.service';
import type { MyIdeaRow } from './ideas.types';
import type { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { ResolvedIdeasConfig } from './ideas.config';
import type { IdeasRepository } from './ideas.repository';
import type { IdeaRecord } from './ideas.types';
import { IdeasService } from './ideas.service';

const NOW = new Date('2026-09-29T12:00:00.000Z');
const SUBMITTED_AT = new Date('2026-09-20T09:00:00.000Z');
const AUTHOR = { id: 7, role: 'USER' as const };
const ADMIN = { id: 31, role: 'ADMIN' as const };
const JUSTIFICATION = 'Aprovada pelo comitê de inovação.';
const TX = { __tx: true } as unknown as TransactionContext;

function ideaRecord(overrides: Partial<IdeaRecord> = {}): IdeaRecord {
  return {
    id: 42,
    authorId: 7,
    title: 'Chatbot de onboarding',
    description: 'Assistente para novos colaboradores.',
    status: 'SUBMITTED',
    submittedAt: SUBMITTED_AT,
    approvedAt: null,
    implementedAt: null,
    rejectedAt: null,
    createdAt: SUBMITTED_AT,
    updatedAt: SUBMITTED_AT,
    category: null,
    summary: null,
    aiStatus: 'PENDING',
    aiProvider: null,
    aiProcessedAt: null,
    ...overrides,
  };
}

function scoreEvent(
  overrides: Partial<ScoreEventRecord> = {},
): ScoreEventRecord {
  return {
    id: 100,
    userId: 7,
    ideaId: 42,
    eventType: 'IDEA_SUBMITTED',
    points: 10,
    occurredAt: NOW,
    createdAt: NOW,
    ...overrides,
  };
}

describe('IdeasService', () => {
  let ideas: jest.Mocked<
    Pick<
      IdeasRepository,
      | 'findUserRole'
      | 'create'
      | 'findById'
      | 'updateStatusIfCurrent'
      | 'findByAuthorWithPoints'
    >
  >;
  let events: jest.Mocked<
    Pick<EventsService, 'recordAutomaticEvent' | 'logOutcome'>
  >;
  let runner: { run: jest.Mock };
  let classification: { enqueue: jest.Mock };
  let audit: jest.Mocked<Pick<AuditLogsRepository, 'create'>>;
  let config: ResolvedIdeasConfig;
  let service: IdeasService;

  function buildService(): IdeasService {
    return new IdeasService(
      runner as unknown as TransactionRunner,
      ideas as unknown as IdeasRepository,
      events as unknown as EventsService,
      new ScoringService(),
      { now: () => NOW },
      classification as unknown as IdeaClassificationService,
      audit as unknown as AuditLogsRepository,
      config,
    );
  }

  beforeEach(() => {
    ideas = {
      findUserRole: jest.fn().mockResolvedValue('USER'),
      create: jest.fn(),
      findById: jest.fn(),
      updateStatusIfCurrent: jest.fn(),
      findByAuthorWithPoints: jest.fn(),
    };
    events = {
      recordAutomaticEvent: jest.fn(),
      logOutcome: jest.fn(),
    };
    runner = {
      run: jest.fn((work: (tx: TransactionContext) => Promise<unknown>) =>
        work(TX),
      ),
    };
    classification = { enqueue: jest.fn().mockReturnValue(true) };
    audit = { create: jest.fn().mockResolvedValue({ id: 900 }) };
    // Os testes da simulação partem da auto-avaliação ligada (demo).
    config = { selfReview: true };
    service = buildService();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('create', () => {
    const command = {
      authorId: 7,
      title: 'Chatbot de onboarding',
      description: 'Assistente para novos colaboradores.',
    };

    it('deve criar a ideia SUBMITTED com a data atual quando o autor existe', async () => {
      // Arrange
      const created = ideaRecord({ submittedAt: NOW });
      ideas.create.mockResolvedValue(created);
      events.recordAutomaticEvent.mockResolvedValue({
        created: true,
        event: scoreEvent(),
      });

      // Act
      const result = await service.create(command);

      // Assert
      expect(ideas.create).toHaveBeenCalledWith(TX, {
        ...command,
        submittedAt: NOW,
      });
      expect(result.idea).toBe(created);
    });

    it('deve gerar IDEA_SUBMITTED na mesma transação quando a ideia é criada', async () => {
      // Arrange
      const created = ideaRecord({ submittedAt: NOW });
      const event = scoreEvent();
      ideas.create.mockResolvedValue(created);
      events.recordAutomaticEvent.mockResolvedValue({ created: true, event });

      // Act
      const result = await service.create(command);

      // Assert
      expect(events.recordAutomaticEvent).toHaveBeenCalledWith(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: NOW,
      });
      expect(runner.run).toHaveBeenCalledTimes(1);
      expect(result.scoreEvent).toBe(event);
    });

    it('deve agendar a classificação por IA após o commit quando a ideia é criada', async () => {
      // Arrange
      const order: string[] = [];
      runner.run.mockImplementation(
        async (work: (tx: TransactionContext) => Promise<unknown>) => {
          const result = await work(TX);
          order.push('commit');
          return result;
        },
      );
      classification.enqueue.mockImplementation(() => {
        order.push('enqueue');
        return true;
      });
      ideas.create.mockResolvedValue(ideaRecord({ submittedAt: NOW }));
      events.recordAutomaticEvent.mockResolvedValue({
        created: true,
        event: scoreEvent(),
      });

      // Act
      const result = await service.create(command);

      // Assert
      expect(classification.enqueue).toHaveBeenCalledWith(42);
      expect(order).toEqual(['commit', 'enqueue']);
      expect(result.idea.aiStatus).toBe('PENDING');
    });

    it('deve não agendar classificação quando a transação da criação falha', async () => {
      ideas.findUserRole.mockResolvedValue(null);

      await expect(service.create(command)).rejects.toBeInstanceOf(
        BusinessRuleViolationError,
      );

      expect(classification.enqueue).not.toHaveBeenCalled();
    });

    it('deve lançar erro 422 de negócio sem criar a ideia quando o autor não existe', async () => {
      ideas.findUserRole.mockResolvedValue(null);

      const act = service.create(command);

      await expect(act).rejects.toBeInstanceOf(BusinessRuleViolationError);
      await expect(service.create(command)).rejects.toMatchObject({
        code: 'AUTHOR_NOT_FOUND',
      });
      expect(ideas.create).not.toHaveBeenCalled();
    });

    it('deve lançar 422 ADMIN_NOT_SCORABLE sem criar a ideia quando o autor é ADMIN', async () => {
      // Arrange
      ideas.findUserRole.mockResolvedValue('ADMIN');

      // Act
      const act = service.create({ ...command, authorId: 31 });

      // Assert
      await expect(act).rejects.toBeInstanceOf(BusinessRuleViolationError);
      await expect(act).rejects.toMatchObject({
        code: 'ADMIN_NOT_SCORABLE',
        details: { userId: 31 },
      });
      expect(ideas.create).not.toHaveBeenCalled();
      expect(events.recordAutomaticEvent).not.toHaveBeenCalled();
      expect(classification.enqueue).not.toHaveBeenCalled();
    });

    it('deve logar idea.created sem título, descrição ou dados pessoais quando a ideia é criada', async () => {
      // Arrange
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      ideas.create.mockResolvedValue(ideaRecord());
      events.recordAutomaticEvent.mockResolvedValue({
        created: true,
        event: scoreEvent(),
      });

      // Act
      await service.create(command);

      // Assert
      expect(logSpy).toHaveBeenCalledWith({
        event: 'idea.created',
        ideaId: 42,
        authorId: 7,
        status: 'SUBMITTED',
      });
      expect(events.logOutcome).toHaveBeenCalledWith(
        expect.objectContaining({ created: true }),
        'idea_created',
      );
    });

    it('deve propagar o erro sem logar quando a gravação do evento falha', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      ideas.create.mockResolvedValue(ideaRecord());
      events.recordAutomaticEvent.mockRejectedValue(
        new Error('falha no ledger'),
      );

      await expect(service.create(command)).rejects.toThrow('falha no ledger');
      expect(logSpy).not.toHaveBeenCalled();
      expect(events.logOutcome).not.toHaveBeenCalled();
    });
  });

  describe('changeStatus', () => {
    it('deve aprovar a ideia e gerar IDEA_APPROVED quando a ideia está SUBMITTED', async () => {
      // Arrange
      const current = ideaRecord();
      const updated = ideaRecord({
        status: 'APPROVED_FOR_EVALUATION',
        approvedAt: NOW,
      });
      const event = scoreEvent({ eventType: 'IDEA_APPROVED', points: 50 });
      ideas.findById.mockResolvedValue(current);
      ideas.updateStatusIfCurrent.mockResolvedValue(updated);
      events.recordAutomaticEvent.mockResolvedValue({ created: true, event });

      // Act
      const result = await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
        },
        AUTHOR,
      );

      // Assert
      expect(ideas.updateStatusIfCurrent).toHaveBeenCalledWith(
        TX,
        42,
        'SUBMITTED',
        {
          status: 'APPROVED_FOR_EVALUATION',
          dates: { approvedAt: NOW },
        },
      );
      expect(events.recordAutomaticEvent).toHaveBeenCalledWith(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_APPROVED',
        occurredAt: NOW,
      });
      expect(result).toEqual({ idea: updated, scoreEvent: event });
    });

    it('deve implementar a ideia e gerar IDEA_IMPLEMENTED quando a ideia está aprovada', async () => {
      // Arrange
      const approvedAt = new Date('2026-09-25T00:00:00.000Z');
      ideas.findById.mockResolvedValue(
        ideaRecord({ status: 'APPROVED_FOR_EVALUATION', approvedAt }),
      );
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ status: 'IMPLEMENTED', approvedAt, implementedAt: NOW }),
      );
      events.recordAutomaticEvent.mockResolvedValue({
        created: true,
        event: scoreEvent({ eventType: 'IDEA_IMPLEMENTED', points: 200 }),
      });

      // Act
      const result = await service.changeStatus(
        {
          ideaId: 42,
          status: 'IMPLEMENTED',
        },
        AUTHOR,
      );

      // Assert
      expect(events.recordAutomaticEvent).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({ eventType: 'IDEA_IMPLEMENTED' }),
      );
      expect(result.scoreEvent?.points).toBe(200);
    });

    it('deve rejeitar a ideia sem gerar evento de pontuação quando o destino é REJECTED', async () => {
      // Arrange
      ideas.findById.mockResolvedValue(ideaRecord());
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ status: 'REJECTED', rejectedAt: NOW }),
      );

      // Act
      const result = await service.changeStatus(
        {
          ideaId: 42,
          status: 'REJECTED',
        },
        AUTHOR,
      );

      // Assert
      expect(result.scoreEvent).toBeNull();
      expect(events.recordAutomaticEvent).not.toHaveBeenCalled();
      expect(events.logOutcome).not.toHaveBeenCalled();
    });

    it('deve lançar InvalidIdeaTransitionError sem atualizar quando a transição é inválida', async () => {
      ideas.findById.mockResolvedValue(ideaRecord({ status: 'SUBMITTED' }));

      await expect(
        service.changeStatus({ ideaId: 42, status: 'IMPLEMENTED' }, AUTHOR),
      ).rejects.toBeInstanceOf(InvalidIdeaTransitionError);
      expect(ideas.updateStatusIfCurrent).not.toHaveBeenCalled();
      expect(events.recordAutomaticEvent).not.toHaveBeenCalled();
    });

    it('deve lançar InvalidIdeaTransitionError quando a ideia já está implementada e é rejeitada', async () => {
      ideas.findById.mockResolvedValue(
        ideaRecord({
          status: 'IMPLEMENTED',
          approvedAt: NOW,
          implementedAt: NOW,
        }),
      );

      await expect(
        service.changeStatus({ ideaId: 42, status: 'REJECTED' }, AUTHOR),
      ).rejects.toMatchObject({ code: 'INVALID_STATUS_TRANSITION' });
    });

    it('deve lançar ResourceNotFoundError quando a ideia não existe', async () => {
      ideas.findById.mockResolvedValue(null);

      await expect(
        service.changeStatus({ ideaId: 999, status: 'REJECTED' }, AUTHOR),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });

    it('deve lançar ConflictError sem gerar evento quando o status mudou concorrentemente', async () => {
      ideas.findById.mockResolvedValue(ideaRecord());
      ideas.updateStatusIfCurrent.mockResolvedValue(null);

      await expect(
        service.changeStatus(
          { ideaId: 42, status: 'APPROVED_FOR_EVALUATION' },
          AUTHOR,
        ),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(events.recordAutomaticEvent).not.toHaveBeenCalled();
    });

    it('deve devolver o evento existente sem duplicar pontos quando o evento automático já existia', async () => {
      // Arrange
      const existing = scoreEvent({
        id: 5,
        eventType: 'IDEA_APPROVED',
        points: 50,
      });
      const outcome: RecordEventOutcome = { created: false, event: existing };
      ideas.findById.mockResolvedValue(ideaRecord());
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ status: 'APPROVED_FOR_EVALUATION', approvedAt: NOW }),
      );
      events.recordAutomaticEvent.mockResolvedValue(outcome);

      // Act
      const result = await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
        },
        AUTHOR,
      );

      // Assert
      expect(result.scoreEvent).toBe(existing);
      expect(events.logOutcome).toHaveBeenCalledWith(
        outcome,
        'idea_status_changed',
      );
    });

    it('deve logar idea.status_changed com status anterior e novo quando a transição ocorre', async () => {
      // Arrange
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      ideas.findById.mockResolvedValue(ideaRecord());
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ status: 'REJECTED', rejectedAt: NOW }),
      );

      // Act
      await service.changeStatus({ ideaId: 42, status: 'REJECTED' }, AUTHOR);

      // Assert
      expect(logSpy).toHaveBeenCalledWith({
        event: 'idea.status_changed',
        ideaId: 42,
        authorId: 7,
        from: 'SUBMITTED',
        to: 'REJECTED',
        changedBy: 7,
        auditLogId: null,
      });
    });
  });

  describe('changeStatus (permissão da simulação)', () => {
    it('deve lançar 403 FORBIDDEN_IDEA sem atualizar quando um USER avança a ideia de outro autor', async () => {
      // Arrange
      ideas.findById.mockResolvedValue(ideaRecord({ authorId: 8 }));

      // Act
      const act = service.changeStatus(
        { ideaId: 42, status: 'APPROVED_FOR_EVALUATION' },
        AUTHOR,
      );

      // Assert
      await expect(act).rejects.toBeInstanceOf(ForbiddenError);
      await expect(act).rejects.toMatchObject({ code: 'FORBIDDEN_IDEA' });
      expect(ideas.updateStatusIfCurrent).not.toHaveBeenCalled();
      expect(events.recordAutomaticEvent).not.toHaveBeenCalled();
    });

    it('deve pontuar o autor quando um ADMIN avança a ideia de outro usuário com justificativa', async () => {
      // Arrange
      ideas.findById.mockResolvedValue(ideaRecord({ authorId: 8 }));
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({
          authorId: 8,
          status: 'APPROVED_FOR_EVALUATION',
          approvedAt: NOW,
        }),
      );
      events.recordAutomaticEvent.mockResolvedValue({
        created: true,
        event: scoreEvent({
          userId: 8,
          eventType: 'IDEA_APPROVED',
          points: 50,
        }),
      });

      // Act
      const result = await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
          justification: JUSTIFICATION,
        },
        ADMIN,
      );

      // Assert
      expect(result.idea.status).toBe('APPROVED_FOR_EVALUATION');
      expect(events.recordAutomaticEvent).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({ userId: 8, eventType: 'IDEA_APPROVED' }),
      );
    });

    it('deve lançar 403 SELF_REVIEW_DISABLED sem atualizar quando o autor avança a própria ideia com a auto-avaliação desligada', async () => {
      // Arrange
      config = { selfReview: false };
      service = buildService();
      ideas.findById.mockResolvedValue(ideaRecord());

      // Act
      const act = service.changeStatus(
        { ideaId: 42, status: 'APPROVED_FOR_EVALUATION' },
        AUTHOR,
      );

      // Assert
      await expect(act).rejects.toBeInstanceOf(ForbiddenError);
      await expect(act).rejects.toMatchObject({
        code: 'SELF_REVIEW_DISABLED',
        details: { ideaId: 42 },
      });
      expect(ideas.updateStatusIfCurrent).not.toHaveBeenCalled();
      expect(events.recordAutomaticEvent).not.toHaveBeenCalled();
    });

    it('deve lançar 403 FORBIDDEN_IDEA quando um USER avança a ideia de outro com a auto-avaliação desligada', async () => {
      config = { selfReview: false };
      service = buildService();
      ideas.findById.mockResolvedValue(ideaRecord({ authorId: 8 }));

      const act = service.changeStatus(
        { ideaId: 42, status: 'APPROVED_FOR_EVALUATION' },
        AUTHOR,
      );

      await expect(act).rejects.toMatchObject({ code: 'FORBIDDEN_IDEA' });
    });

    it('deve permitir o ADMIN com justificativa quando a auto-avaliação está desligada', async () => {
      // Arrange
      config = { selfReview: false };
      service = buildService();
      ideas.findById.mockResolvedValue(ideaRecord());
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ status: 'REJECTED', rejectedAt: NOW }),
      );

      // Act
      const result = await service.changeStatus(
        { ideaId: 42, status: 'REJECTED', justification: JUSTIFICATION },
        ADMIN,
      );

      // Assert
      expect(result.idea.status).toBe('REJECTED');
      expect(audit.create).toHaveBeenCalledTimes(1);
    });

    it('deve ignorar a justificativa sem gravar auditoria quando o autor avança a própria ideia', async () => {
      // Arrange
      ideas.findById.mockResolvedValue(ideaRecord());
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ status: 'REJECTED', rejectedAt: NOW }),
      );

      // Act
      await service.changeStatus(
        { ideaId: 42, status: 'REJECTED', justification: JUSTIFICATION },
        AUTHOR,
      );

      // Assert
      expect(audit.create).not.toHaveBeenCalled();
    });

    it('deve lançar 404 antes de checar permissão quando a ideia não existe', async () => {
      ideas.findById.mockResolvedValue(null);

      await expect(
        service.changeStatus({ ideaId: 999, status: 'REJECTED' }, AUTHOR),
      ).rejects.toMatchObject({ code: 'IDEA_NOT_FOUND' });
    });
  });

  describe('changeStatus (ADMIN: justificativa e auditoria)', () => {
    function arrangeApproval(created = true) {
      ideas.findById.mockResolvedValue(ideaRecord({ authorId: 8 }));
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({
          authorId: 8,
          status: 'APPROVED_FOR_EVALUATION',
          approvedAt: NOW,
        }),
      );
      events.recordAutomaticEvent.mockResolvedValue({
        created,
        event: scoreEvent({
          id: 555,
          userId: 8,
          eventType: 'IDEA_APPROVED',
          points: 50,
        }),
      });
    }

    it.each([[undefined], [''], ['curta'], ['   123456789   ']])(
      'deve lançar 400 INVALID_JUSTIFICATION sem abrir transação quando a justificativa do ADMIN é %p',
      async (justification) => {
        // Act
        const act = service.changeStatus(
          { ideaId: 42, status: 'APPROVED_FOR_EVALUATION', justification },
          ADMIN,
        );

        // Assert
        await expect(act).rejects.toBeInstanceOf(InvalidRequestError);
        await expect(act).rejects.toMatchObject({
          code: 'INVALID_JUSTIFICATION',
        });
        expect(runner.run).not.toHaveBeenCalled();
        expect(ideas.updateStatusIfCurrent).not.toHaveBeenCalled();
        expect(audit.create).not.toHaveBeenCalled();
      },
    );

    it('deve gravar IDEA_STATUS_CHANGE na mesma transação com payload from/to/autor/evento quando o ADMIN avança a ideia', async () => {
      // Arrange
      arrangeApproval();

      // Act
      await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
          justification: `  ${JUSTIFICATION}  `,
        },
        ADMIN,
      );

      // Assert
      expect(runner.run).toHaveBeenCalledTimes(1);
      expect(audit.create).toHaveBeenCalledWith(
        TX,
        {
          actorId: 31,
          action: 'IDEA_STATUS_CHANGE',
          targetType: 'IDEA',
          targetId: 42,
          justification: JUSTIFICATION,
          payload: {
            from: 'SUBMITTED',
            to: 'APPROVED_FOR_EVALUATION',
            authorId: 8,
            scoreEventId: 555,
          },
        },
        NOW,
      );
    });

    it('deve gravar a auditoria depois do evento quando o ADMIN avança a ideia', async () => {
      // Arrange
      const order: string[] = [];
      arrangeApproval();
      events.recordAutomaticEvent.mockImplementation(() => {
        order.push('event');
        return Promise.resolve({
          created: true,
          event: scoreEvent({ id: 555, eventType: 'IDEA_APPROVED' }),
        });
      });
      audit.create.mockImplementation(() => {
        order.push('audit');
        return Promise.resolve({ id: 900 });
      });

      // Act
      await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
          justification: JUSTIFICATION,
        },
        ADMIN,
      );

      // Assert
      expect(order).toEqual(['event', 'audit']);
    });

    it('deve gravar scoreEventId null na auditoria quando o ADMIN rejeita a ideia', async () => {
      // Arrange
      ideas.findById.mockResolvedValue(ideaRecord({ authorId: 8 }));
      ideas.updateStatusIfCurrent.mockResolvedValue(
        ideaRecord({ authorId: 8, status: 'REJECTED', rejectedAt: NOW }),
      );

      // Act
      await service.changeStatus(
        { ideaId: 42, status: 'REJECTED', justification: JUSTIFICATION },
        ADMIN,
      );

      // Assert
      expect(audit.create).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({
          payload: {
            from: 'SUBMITTED',
            to: 'REJECTED',
            authorId: 8,
            scoreEventId: null,
          },
        }),
        NOW,
      );
    });

    it('deve gravar scoreEventId null quando o evento automático já existia (nenhum ponto novo)', async () => {
      arrangeApproval(false);

      await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
          justification: JUSTIFICATION,
        },
        ADMIN,
      );

      expect(audit.create).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({
          payload: expect.objectContaining({ scoreEventId: null }),
        }),
        NOW,
      );
    });

    it('deve logar o id da auditoria quando o ADMIN avança a ideia', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      arrangeApproval();

      await service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
          justification: JUSTIFICATION,
        },
        ADMIN,
      );

      expect(logSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'idea.status_changed',
          changedBy: 31,
          auditLogId: 900,
        }),
      );
    });

    it('deve propagar o erro sem logar quando a gravação da auditoria falha (rollback da transação)', async () => {
      // Arrange
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      arrangeApproval();
      audit.create.mockRejectedValue(new Error('audit falhou'));

      // Act
      const act = service.changeStatus(
        {
          ideaId: 42,
          status: 'APPROVED_FOR_EVALUATION',
          justification: JUSTIFICATION,
        },
        ADMIN,
      );

      // Assert
      await expect(act).rejects.toThrow('audit falhou');
      expect(logSpy).not.toHaveBeenCalled();
      expect(events.logOutcome).not.toHaveBeenCalled();
    });

    it('deve lançar 404 sem gravar auditoria quando o ADMIN informa ideia inexistente', async () => {
      ideas.findById.mockResolvedValue(null);

      await expect(
        service.changeStatus(
          { ideaId: 999, status: 'REJECTED', justification: JUSTIFICATION },
          ADMIN,
        ),
      ).rejects.toMatchObject({ code: 'IDEA_NOT_FOUND' });
      expect(audit.create).not.toHaveBeenCalled();
    });
  });

  describe('listMine', () => {
    function row(overrides: Partial<MyIdeaRow> = {}): MyIdeaRow {
      return {
        id: 42,
        title: 'Chatbot de onboarding',
        description: 'Assistente para novos colaboradores.',
        status: 'SUBMITTED',
        submittedAt: SUBMITTED_AT,
        approvedAt: null,
        implementedAt: null,
        rejectedAt: null,
        points: 10,
        category: 'PROCESS',
        summary: 'Melhoria de processo: chatbot de onboarding.',
        aiStatus: 'COMPLETED',
        aiProvider: 'heuristic',
        aiProcessedAt: SUBMITTED_AT,
        ...overrides,
      };
    }

    it('deve devolver as ideias do autor com pontos e transições permitidas quando a auto-avaliação está ligada', async () => {
      // Arrange
      ideas.findByAuthorWithPoints.mockResolvedValue([
        row({ id: 3, status: 'SUBMITTED' }),
        row({ id: 2, status: 'APPROVED_FOR_EVALUATION', points: 60 }),
        row({ id: 1, status: 'IMPLEMENTED', points: 260 }),
        row({ id: 0, status: 'REJECTED', points: 10 }),
      ]);

      // Act
      const result = await service.listMine(AUTHOR);

      // Assert
      expect(ideas.findByAuthorWithPoints).toHaveBeenCalledWith(7);
      expect(result.map((i) => [i.id, i.points, i.allowedTransitions])).toEqual(
        [
          [3, 10, ['APPROVED_FOR_EVALUATION', 'REJECTED']],
          [2, 60, ['IMPLEMENTED', 'REJECTED']],
          [1, 260, []],
          [0, 10, []],
        ],
      );
      expect(result[0]).toMatchObject({ title: 'Chatbot de onboarding' });
    });

    it('deve devolver allowedTransitions vazio quando a auto-avaliação está desligada', async () => {
      // Arrange
      config = { selfReview: false };
      service = buildService();
      ideas.findByAuthorWithPoints.mockResolvedValue([row()]);

      // Act
      const result = await service.listMine(AUTHOR);

      // Assert
      expect(result[0].allowedTransitions).toEqual([]);
    });

    it('deve devolver allowedTransitions vazio quando quem lista é ADMIN', async () => {
      ideas.findByAuthorWithPoints.mockResolvedValue([row()]);

      const result = await service.listMine(ADMIN);

      expect(result[0].allowedTransitions).toEqual([]);
    });

    it('deve devolver uma cópia das transições quando monta a resposta', async () => {
      ideas.findByAuthorWithPoints.mockResolvedValue([row(), row({ id: 43 })]);

      const [first, second] = await service.listMine(AUTHOR);
      first.allowedTransitions.push('IMPLEMENTED');

      expect(second.allowedTransitions).toEqual([
        'APPROVED_FOR_EVALUATION',
        'REJECTED',
      ]);
    });

    it('deve devolver lista vazia quando o usuário não tem ideias', async () => {
      ideas.findByAuthorWithPoints.mockResolvedValue([]);

      await expect(service.listMine(AUTHOR)).resolves.toEqual([]);
    });
  });

  describe('create com classificação real em segundo plano', () => {
    const command = {
      authorId: 7,
      title: 'Chatbot de onboarding',
      description: 'Assistente para novos colaboradores.',
    };

    function buildWithProvider(
      classifyIdea: AiProvider['classifyIdea'],
    ): { service: IdeasService; queue: IdeaClassificationService } {
      const repo = {
        ...ideas,
        findClassificationSource: jest.fn().mockResolvedValue({
          id: 42,
          title: command.title,
          description: command.description,
        }),
        saveClassification: jest.fn().mockResolvedValue(true),
        markClassificationFailed: jest.fn().mockResolvedValue(true),
      };
      const clock: Clock = { now: () => NOW };
      const provider: AiProvider = {
        name: 'claude',
        classifyIdea,
        summarizeRankingInsights: jest.fn(),
      };
      const queue = new IdeaClassificationService(
        repo as unknown as IdeasRepository,
        provider,
        resolveAiConfig({}, jest.fn()),
        clock,
      );
      return {
        queue,
        service: new IdeasService(
          runner as unknown as TransactionRunner,
          repo as unknown as IdeasRepository,
          events as unknown as EventsService,
          new ScoringService(),
          clock,
          queue,
          audit as unknown as AuditLogsRepository,
          config,
        ),
      };
    }

    beforeEach(() => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      ideas.create.mockResolvedValue(ideaRecord({ submittedAt: NOW }));
      events.recordAutomaticEvent.mockResolvedValue({
        created: true,
        event: scoreEvent(),
      });
    });

    it('deve criar a ideia PENDING quando o provider de IA lança erro', async () => {
      // Arrange
      const { service, queue } = buildWithProvider(() =>
        Promise.reject(new Error('IA indisponível')),
      );

      // Act
      const result = await service.create(command);
      await queue.whenIdle();

      // Assert
      expect(result.idea.aiStatus).toBe('PENDING');
      expect(result.scoreEvent?.eventType).toBe('IDEA_SUBMITTED');
    });

    it('deve responder sem esperar a IA quando o provider demora', async () => {
      // Arrange
      let release: () => void = () => undefined;
      const { service, queue } = buildWithProvider(
        () =>
          new Promise((resolve) => {
            release = () =>
              resolve({ category: 'OTHER', summary: 'x', provider: 'claude' });
          }),
      );

      // Act
      const result = await service.create(command);

      // Assert
      expect(result.idea.id).toBe(42);
      expect(result.idea.aiStatus).toBe('PENDING');
      await new Promise((resolve) => setImmediate(resolve));
      release();
      await queue.whenIdle();
    });
  });
});
