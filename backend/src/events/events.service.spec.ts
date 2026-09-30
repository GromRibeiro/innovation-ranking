import { Logger } from '@nestjs/common';
import type { Clock } from '../common/clock/clock';
import {
  BusinessRuleViolationError,
  ResourceNotFoundError,
  ScoringConfigurationError,
} from '../common/errors/domain-errors';
import type {
  TransactionContext,
  TransactionRunner,
} from '../prisma/transaction';
import type { ScoringRulesRepository } from '../scoring/scoring-rules.repository';
import { ScoringService } from '../scoring/scoring.service';
import type { IdeaForEvent, ScoreEventRecord } from './events.types';
import { EventsService } from './events.service';
import type { ScoreEventsRepository } from './score-events.repository';

const NOW = new Date('2026-09-29T12:00:00.000Z');
const TX = { __tx: true } as unknown as TransactionContext;

const RULES = [
  { eventType: 'IDEA_SUBMITTED' as const, points: 10 },
  { eventType: 'IDEA_APPROVED' as const, points: 50 },
  { eventType: 'IDEA_IMPLEMENTED' as const, points: 200 },
];

function ideaForEvent(overrides: Partial<IdeaForEvent> = {}): IdeaForEvent {
  return {
    id: 42,
    authorId: 7,
    status: 'SUBMITTED',
    submittedAt: new Date('2026-09-10T10:00:00.000Z'),
    approvedAt: null,
    implementedAt: null,
    rejectedAt: null,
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
    occurredAt: new Date('2026-09-10T10:00:00.000Z'),
    createdAt: NOW,
    ...overrides,
  };
}

describe('EventsService', () => {
  let repository: jest.Mocked<
    Pick<
      ScoreEventsRepository,
      | 'findIdeaForEvent'
      | 'findAutomaticEventsByIdea'
      | 'insertAutomaticEventIfAbsent'
      | 'incrementMonthlyScore'
      | 'insertManualEvent'
    >
  >;
  let rules: jest.Mocked<Pick<ScoringRulesRepository, 'findAll'>>;
  let runner: { run: jest.Mock };
  let service: EventsService;

  beforeEach(() => {
    repository = {
      findIdeaForEvent: jest.fn(),
      findAutomaticEventsByIdea: jest.fn().mockResolvedValue([]),
      insertAutomaticEventIfAbsent: jest.fn(),
      incrementMonthlyScore: jest.fn().mockResolvedValue(undefined),
      insertManualEvent: jest.fn(),
    };
    rules = { findAll: jest.fn().mockResolvedValue(RULES) };
    runner = {
      run: jest.fn((work: (tx: TransactionContext) => Promise<unknown>) =>
        work(TX),
      ),
    };
    const clock: Clock = { now: () => NOW };
    service = new EventsService(
      runner as unknown as TransactionRunner,
      repository as unknown as ScoreEventsRepository,
      rules as unknown as ScoringRulesRepository,
      new ScoringService(),
      clock,
    );
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('recordAutomaticEvent', () => {
    it('deve gravar o evento com o peso vigente como snapshot quando não existe evento igual', async () => {
      // Arrange
      const inserted = scoreEvent({ eventType: 'IDEA_APPROVED', points: 50 });
      repository.insertAutomaticEventIfAbsent.mockResolvedValue(inserted);

      // Act
      const outcome = await service.recordAutomaticEvent(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_APPROVED',
        occurredAt: inserted.occurredAt,
      });

      // Assert
      expect(outcome).toEqual({ created: true, event: inserted });
      expect(repository.insertAutomaticEventIfAbsent).toHaveBeenCalledWith(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_APPROVED',
        occurredAt: inserted.occurredAt,
        points: 50,
        recordedAt: NOW,
      });
    });

    it('deve incrementar o agregado do mês UTC do evento na mesma transação quando grava o evento', async () => {
      // Arrange
      const inserted = scoreEvent({
        occurredAt: new Date('2026-08-31T23:30:00.000Z'),
      });
      repository.insertAutomaticEventIfAbsent.mockResolvedValue(inserted);

      // Act
      await service.recordAutomaticEvent(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: inserted.occurredAt,
      });

      // Assert
      expect(repository.incrementMonthlyScore).toHaveBeenCalledWith(TX, {
        userId: 7,
        year: 2026,
        month: 8,
        points: 10,
        recordedAt: NOW,
      });
    });

    it('deve ler as regras dentro da transação quando calcula os pontos', async () => {
      repository.insertAutomaticEventIfAbsent.mockResolvedValue(scoreEvent());

      await service.recordAutomaticEvent(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: NOW,
      });

      expect(rules.findAll).toHaveBeenCalledWith(TX);
    });

    it('deve usar o novo peso quando a regra foi alterada antes do evento', async () => {
      // Arrange
      rules.findAll.mockResolvedValue([
        { eventType: 'IDEA_IMPLEMENTED', points: 300 },
      ]);
      repository.insertAutomaticEventIfAbsent.mockImplementation((_tx, input) =>
        Promise.resolve(
          scoreEvent({ eventType: input.eventType, points: input.points }),
        ),
      );

      // Act
      const outcome = await service.recordAutomaticEvent(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_IMPLEMENTED',
        occurredAt: NOW,
      });

      // Assert
      expect(outcome.event.points).toBe(300);
    });

    it('deve devolver o evento existente sem gravar nem somar pontos quando o evento já existe', async () => {
      // Arrange
      const existing = scoreEvent({ id: 9, eventType: 'IDEA_SUBMITTED' });
      repository.findAutomaticEventsByIdea.mockResolvedValue([existing]);

      // Act
      const outcome = await service.recordAutomaticEvent(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: NOW,
      });

      // Assert
      expect(outcome).toEqual({ created: false, event: existing });
      expect(repository.insertAutomaticEventIfAbsent).not.toHaveBeenCalled();
      expect(repository.incrementMonthlyScore).not.toHaveBeenCalled();
    });

    it('deve devolver o evento vencedor sem somar pontos quando outra transação gravou o mesmo evento antes (corrida)', async () => {
      // Arrange
      const winner = scoreEvent({ id: 55 });
      repository.findAutomaticEventsByIdea
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([winner]);
      repository.insertAutomaticEventIfAbsent.mockResolvedValue(null);

      // Act
      const outcome = await service.recordAutomaticEvent(TX, {
        userId: 7,
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: NOW,
      });

      // Assert
      expect(outcome).toEqual({ created: false, event: winner });
      expect(repository.incrementMonthlyScore).not.toHaveBeenCalled();
    });

    it('deve lançar erro quando o INSERT é ignorado e o evento vencedor não é encontrado', async () => {
      repository.insertAutomaticEventIfAbsent.mockResolvedValue(null);

      await expect(
        service.recordAutomaticEvent(TX, {
          userId: 7,
          ideaId: 42,
          eventType: 'IDEA_SUBMITTED',
          occurredAt: NOW,
        }),
      ).rejects.toThrow('não gravado e não encontrado');
    });

    it('deve propagar erro de configuração sem gravar quando não há regra para o evento', async () => {
      rules.findAll.mockResolvedValue([]);

      await expect(
        service.recordAutomaticEvent(TX, {
          userId: 7,
          ideaId: 42,
          eventType: 'IDEA_SUBMITTED',
          occurredAt: NOW,
        }),
      ).rejects.toBeInstanceOf(ScoringConfigurationError);
      expect(repository.insertAutomaticEventIfAbsent).not.toHaveBeenCalled();
    });
  });

  describe('register', () => {
    it('deve gravar o evento para o autor da ideia com a data da etapa quando occurredAt não é informado', async () => {
      // Arrange
      const approvedAt = new Date('2026-09-15T08:00:00.000Z');
      repository.findIdeaForEvent.mockResolvedValue(
        ideaForEvent({ status: 'APPROVED_FOR_EVALUATION', approvedAt }),
      );
      repository.insertAutomaticEventIfAbsent.mockImplementation((_tx, input) =>
        Promise.resolve(scoreEvent({ ...input, id: 1 })),
      );

      // Act
      const outcome = await service.register({
        ideaId: 42,
        eventType: 'IDEA_APPROVED',
      });

      // Assert
      expect(outcome.created).toBe(true);
      expect(repository.insertAutomaticEventIfAbsent).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({
          userId: 7,
          occurredAt: approvedAt,
          points: 50,
        }),
      );
      expect(runner.run).toHaveBeenCalledTimes(1);
    });

    it('deve usar o occurredAt informado quando ele está no passado', async () => {
      const occurredAt = new Date('2026-09-20T00:00:00.000Z');
      repository.findIdeaForEvent.mockResolvedValue(ideaForEvent());
      repository.insertAutomaticEventIfAbsent.mockImplementation((_tx, input) =>
        Promise.resolve(scoreEvent({ ...input })),
      );

      await service.register({
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt,
      });

      expect(repository.insertAutomaticEventIfAbsent).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({ occurredAt }),
      );
    });

    it('deve devolver created=false com o evento existente quando o evento é repetido', async () => {
      // Arrange
      const existing = scoreEvent({ id: 3 });
      repository.findIdeaForEvent.mockResolvedValue(ideaForEvent());
      repository.findAutomaticEventsByIdea.mockResolvedValue([existing]);

      // Act
      const outcome = await service.register({
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
      });

      // Assert
      expect(outcome).toEqual({ created: false, event: existing });
      expect(repository.incrementMonthlyScore).not.toHaveBeenCalled();
    });

    it('deve registrar log de duplicidade ignorada quando o evento é repetido', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      repository.findIdeaForEvent.mockResolvedValue(ideaForEvent());
      repository.findAutomaticEventsByIdea.mockResolvedValue([
        scoreEvent({ id: 3 }),
      ]);

      await service.register({ ideaId: 42, eventType: 'IDEA_SUBMITTED' });

      expect(logSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'score_event.duplicate_ignored',
          scoreEventId: 3,
          ideaId: 42,
        }),
      );
    });

    it('deve lançar ResourceNotFoundError quando a ideia não existe', async () => {
      repository.findIdeaForEvent.mockResolvedValue(null);

      await expect(
        service.register({ ideaId: 999, eventType: 'IDEA_SUBMITTED' }),
      ).rejects.toMatchObject({ code: 'IDEA_NOT_FOUND' });
      await expect(
        service.register({ ideaId: 999, eventType: 'IDEA_SUBMITTED' }),
      ).rejects.toBeInstanceOf(ResourceNotFoundError);
    });

    it('deve lançar erro de regra de negócio quando a ideia ainda não alcançou a etapa do evento', async () => {
      repository.findIdeaForEvent.mockResolvedValue(ideaForEvent());

      await expect(
        service.register({ ideaId: 42, eventType: 'IDEA_IMPLEMENTED' }),
      ).rejects.toMatchObject({ code: 'EVENT_NOT_APPLICABLE' });
      expect(repository.insertAutomaticEventIfAbsent).not.toHaveBeenCalled();
    });

    it('deve lançar EVENT_BEFORE_STAGE sem gravar quando occurredAt é anterior à data da etapa', async () => {
      // Arrange
      repository.findIdeaForEvent.mockResolvedValue(
        ideaForEvent({
          status: 'APPROVED_FOR_EVALUATION',
          approvedAt: new Date('2026-09-15T10:00:00.000Z'),
        }),
      );

      // Act
      const act = service.register({
        ideaId: 42,
        eventType: 'IDEA_APPROVED',
        occurredAt: new Date('2026-09-15T09:59:59.999Z'),
      });

      // Assert
      await expect(act).rejects.toMatchObject({
        code: 'EVENT_BEFORE_STAGE',
        details: {
          ideaId: 42,
          eventType: 'IDEA_APPROVED',
          stageDate: '2026-09-15T10:00:00.000Z',
        },
      });
      expect(repository.insertAutomaticEventIfAbsent).not.toHaveBeenCalled();
      expect(repository.incrementMonthlyScore).not.toHaveBeenCalled();
    });

    it('deve lançar BusinessRuleViolationError quando occurredAt é anterior ao envio da ideia', async () => {
      repository.findIdeaForEvent.mockResolvedValue(ideaForEvent());

      const act = service.register({
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: new Date('2020-01-01T00:00:00.000Z'),
      });

      await expect(act).rejects.toBeInstanceOf(BusinessRuleViolationError);
      await expect(act).rejects.toMatchObject({ code: 'EVENT_BEFORE_STAGE' });
    });

    it('deve aceitar occurredAt igual à data da etapa quando é o limite inferior', async () => {
      // Arrange
      const approvedAt = new Date('2026-09-15T10:00:00.000Z');
      repository.findIdeaForEvent.mockResolvedValue(
        ideaForEvent({ status: 'APPROVED_FOR_EVALUATION', approvedAt }),
      );
      repository.insertAutomaticEventIfAbsent.mockImplementation((_tx, input) =>
        Promise.resolve(scoreEvent({ ...input })),
      );

      // Act
      const outcome = await service.register({
        ideaId: 42,
        eventType: 'IDEA_APPROVED',
        occurredAt: approvedAt,
      });

      // Assert
      expect(outcome.created).toBe(true);
      expect(repository.insertAutomaticEventIfAbsent).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({ occurredAt: approvedAt }),
      );
    });

    it('deve rejeitar sem abrir transação quando occurredAt está no futuro', async () => {
      const act = service.register({
        ideaId: 42,
        eventType: 'IDEA_SUBMITTED',
        occurredAt: new Date('2026-09-30T00:00:00.000Z'),
      });

      await expect(act).rejects.toBeInstanceOf(BusinessRuleViolationError);
      expect(runner.run).not.toHaveBeenCalled();
    });

    it('não deve registrar log quando a transação falha', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      repository.findIdeaForEvent.mockRejectedValue(new Error('db down'));

      await expect(
        service.register({ ideaId: 42, eventType: 'IDEA_SUBMITTED' }),
      ).rejects.toThrow('db down');
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe('recordManualEvent', () => {
    const input = {
      userId: 7,
      ideaId: null,
      eventType: 'MANUAL_ADJUSTMENT' as const,
      points: -30,
      occurredAt: new Date('2026-09-29T11:00:00.000Z'),
      justification: 'Correção de pontos duplicados',
      createdById: 31,
      reversedEventId: null,
    };

    it('deve gravar o evento manual e decrementar o agregado do mês UTC na mesma transação quando os pontos são negativos', async () => {
      // Arrange
      repository.insertManualEvent.mockImplementation((_tx, data) =>
        Promise.resolve({ ...data, id: 500, createdAt: data.recordedAt }),
      );

      // Act
      const event = await service.recordManualEvent(TX, input);

      // Assert
      expect(repository.insertManualEvent).toHaveBeenCalledWith(TX, {
        ...input,
        recordedAt: NOW,
      });
      expect(repository.incrementMonthlyScore).toHaveBeenCalledWith(TX, {
        userId: 7,
        year: 2026,
        month: 9,
        points: -30,
        recordedAt: NOW,
      });
      expect(event.id).toBe(500);
    });

    it('não deve tocar no agregado quando o INSERT falha (ex.: estorno duplo)', async () => {
      repository.insertManualEvent.mockRejectedValue(new Error('P2002'));

      await expect(service.recordManualEvent(TX, input)).rejects.toThrow('P2002');
      expect(repository.incrementMonthlyScore).not.toHaveBeenCalled();
    });
  });

  describe('logOutcome', () => {
    it('deve logar score_event.recorded apenas com ids quando o evento foi criado', () => {
      // Arrange
      const logSpy = jest.spyOn(Logger.prototype, 'log');

      // Act
      service.logOutcome({ created: true, event: scoreEvent() }, 'test');

      // Assert
      expect(logSpy).toHaveBeenCalledWith({
        event: 'score_event.recorded',
        source: 'test',
        scoreEventId: 100,
        ideaId: 42,
        userId: 7,
        eventType: 'IDEA_SUBMITTED',
        points: 10,
      });
    });
  });
});
