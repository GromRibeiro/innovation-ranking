import { Logger } from '@nestjs/common';
import type { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { Clock } from '../common/clock/clock';
import {
  BusinessRuleViolationError,
  ConflictError,
  InvalidRequestError,
  ResourceNotFoundError,
} from '../common/errors/domain-errors';
import type { EventsService } from '../events/events.service';
import type {
  RecordManualEventInput,
  ScoreEventDetails,
  ScoreEventWithReversal,
} from '../events/events.types';
import type { ScoreEventsRepository } from '../events/score-events.repository';
import type {
  TransactionContext,
  TransactionRunner,
} from '../prisma/transaction';
import { ScoringService } from '../scoring/scoring.service';
import type { UsersRepository } from '../users/users.repository';
import { AdminScoresService } from './admin-scores.service';

const NOW = new Date('2026-09-29T12:00:00.000Z');
const TX = { __tx: true } as unknown as TransactionContext;
const ADMIN = { id: 31, role: 'ADMIN' as const };
const JUSTIFICATION = 'Correção de pontos lançados em duplicidade';

function original(
  overrides: Partial<ScoreEventWithReversal> = {},
): ScoreEventWithReversal {
  return {
    id: 251,
    userId: 5,
    ideaId: 139,
    eventType: 'IDEA_SUBMITTED',
    points: 10,
    occurredAt: new Date('2026-08-30T13:44:00.000Z'),
    createdAt: new Date('2026-08-30T13:44:00.000Z'),
    justification: null,
    createdById: null,
    reversedEventId: null,
    reversalEventId: null,
    ...overrides,
  };
}

describe('AdminScoresService', () => {
  let events: { recordManualEvent: jest.Mock };
  let scoreEvents: { findEventWithReversal: jest.Mock };
  let users: { findProfile: jest.Mock };
  let audit: { create: jest.Mock };
  let runner: { run: jest.Mock };
  let service: AdminScoresService;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    events = {
      recordManualEvent: jest.fn(
        (_tx: TransactionContext, input: RecordManualEventInput) =>
          Promise.resolve<ScoreEventDetails>({
            id: 900,
            createdAt: NOW,
            ...input,
          }),
      ),
    };
    scoreEvents = { findEventWithReversal: jest.fn() };
    users = {
      findProfile: jest.fn().mockResolvedValue({
        id: 5,
        name: 'Rafael',
        department: 'RH',
        role: 'USER',
      }),
    };
    audit = { create: jest.fn().mockResolvedValue({ id: 77 }) };
    runner = {
      run: jest.fn((work: (tx: TransactionContext) => Promise<unknown>) =>
        work(TX),
      ),
    };
    const clock: Clock = { now: () => NOW };
    service = new AdminScoresService(
      runner as unknown as TransactionRunner,
      events as unknown as EventsService,
      scoreEvents as unknown as ScoreEventsRepository,
      users as unknown as UsersRepository,
      audit as unknown as AuditLogsRepository,
      new ScoringService(),
      clock,
    );
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('adjust', () => {
    it('deve gravar MANUAL_ADJUSTMENT negativo com o admin do token como autor quando o ajuste é válido', async () => {
      // Act
      const result = await service.adjust(
        { userId: 5, points: -25, justification: `  ${JUSTIFICATION}  ` },
        ADMIN,
      );

      // Assert
      expect(events.recordManualEvent).toHaveBeenCalledWith(TX, {
        userId: 5,
        ideaId: null,
        eventType: 'MANUAL_ADJUSTMENT',
        points: -25,
        occurredAt: NOW,
        justification: JUSTIFICATION,
        createdById: 31,
        reversedEventId: null,
      });
      expect(result).toMatchObject({
        event: { id: 900, points: -25 },
        auditLogId: 77,
      });
    });

    it('deve gravar a auditoria SCORE_ADJUSTMENT na mesma transação quando ajusta', async () => {
      await service.adjust(
        { userId: 5, points: 30, justification: JUSTIFICATION },
        ADMIN,
      );

      expect(runner.run).toHaveBeenCalledTimes(1);
      expect(audit.create).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({
          actorId: 31,
          action: 'SCORE_ADJUSTMENT',
          targetType: 'USER',
          targetId: 5,
          justification: JUSTIFICATION,
          payload: expect.objectContaining({ scoreEventId: 900, points: 30 }),
        }),
        NOW,
      );
    });

    it('deve logar apenas ids e pontos quando o ajuste é concluído', async () => {
      await service.adjust(
        { userId: 5, points: 30, justification: JUSTIFICATION },
        ADMIN,
      );

      expect(logSpy).toHaveBeenCalledWith({
        event: 'admin.score_adjusted',
        actorId: 31,
        userId: 5,
        scoreEventId: 900,
        points: 30,
        auditLogId: 77,
      });
    });

    it('deve rejeitar sem abrir transação quando a justificativa é curta', async () => {
      const act = service.adjust(
        { userId: 5, points: 10, justification: ' curta   ' },
        ADMIN,
      );

      await expect(act).rejects.toBeInstanceOf(InvalidRequestError);
      await expect(act).rejects.toMatchObject({ code: 'INVALID_JUSTIFICATION' });
      expect(runner.run).not.toHaveBeenCalled();
    });

    it.each([0, 10_001, 1.5])(
      'deve rejeitar sem abrir transação quando os pontos são %p',
      async (points) => {
        await expect(
          service.adjust({ userId: 5, points, justification: JUSTIFICATION }, ADMIN),
        ).rejects.toBeInstanceOf(BusinessRuleViolationError);
        expect(runner.run).not.toHaveBeenCalled();
      },
    );

    it('deve lançar 404 sem gravar quando o usuário não existe', async () => {
      users.findProfile.mockResolvedValue(null);

      const act = service.adjust(
        { userId: 999, points: 10, justification: JUSTIFICATION },
        ADMIN,
      );

      await expect(act).rejects.toBeInstanceOf(ResourceNotFoundError);
      expect(events.recordManualEvent).not.toHaveBeenCalled();
      expect(audit.create).not.toHaveBeenCalled();
    });

    it('deve lançar ADMIN_NOT_SCORABLE sem gravar quando o alvo é um administrador', async () => {
      users.findProfile.mockResolvedValue({
        id: 31,
        name: 'Admin',
        department: 'TI',
        role: 'ADMIN',
      });

      await expect(
        service.adjust({ userId: 31, points: 10, justification: JUSTIFICATION }, ADMIN),
      ).rejects.toMatchObject({ code: 'ADMIN_NOT_SCORABLE' });
      expect(events.recordManualEvent).not.toHaveBeenCalled();
    });

    it('deve propagar a falha da auditoria (rollback) sem logar sucesso', async () => {
      audit.create.mockRejectedValue(new Error('audit falhou'));

      await expect(
        service.adjust({ userId: 5, points: 10, justification: JUSTIFICATION }, ADMIN),
      ).rejects.toThrow('audit falhou');
      expect(logSpy).not.toHaveBeenCalled();
    });
  });

  describe('revert', () => {
    it('deve gravar REVERSAL com pontos negados, mesmo usuário e ideia quando o evento não foi estornado', async () => {
      // Arrange
      scoreEvents.findEventWithReversal.mockResolvedValue(original());

      // Act
      const result = await service.revert(
        { eventId: 251, justification: JUSTIFICATION },
        ADMIN,
      );

      // Assert
      expect(scoreEvents.findEventWithReversal).toHaveBeenCalledWith(251, TX);
      expect(events.recordManualEvent).toHaveBeenCalledWith(TX, {
        userId: 5,
        ideaId: 139,
        eventType: 'REVERSAL',
        points: -10,
        occurredAt: NOW,
        justification: JUSTIFICATION,
        createdById: 31,
        reversedEventId: 251,
      });
      expect(result).toMatchObject({
        event: { id: 900, points: -10, reversedEventId: 251 },
        reversedEvent: { id: 251, eventType: 'IDEA_SUBMITTED', points: 10 },
        auditLogId: 77,
      });
    });

    it('deve gravar a auditoria SCORE_REVERSAL com o evento estornado quando estorna', async () => {
      scoreEvents.findEventWithReversal.mockResolvedValue(original());

      await service.revert({ eventId: 251, justification: JUSTIFICATION }, ADMIN);

      expect(audit.create).toHaveBeenCalledWith(
        TX,
        expect.objectContaining({
          action: 'SCORE_REVERSAL',
          targetId: 5,
          payload: expect.objectContaining({ reversedEventId: 251 }),
        }),
        NOW,
      );
    });

    it('deve devolver pontos positivos quando estorna um ajuste negativo', async () => {
      scoreEvents.findEventWithReversal.mockResolvedValue(
        original({ eventType: 'MANUAL_ADJUSTMENT', points: -20, ideaId: null }),
      );

      const result = await service.revert(
        { eventId: 251, justification: JUSTIFICATION },
        ADMIN,
      );

      expect(result.event.points).toBe(20);
    });

    it('deve datar o estorno no evento original quando o relógio está antes dele', async () => {
      const future = new Date('2026-09-30T00:00:00.000Z');
      scoreEvents.findEventWithReversal.mockResolvedValue(
        original({ occurredAt: future }),
      );

      await service.revert({ eventId: 251, justification: JUSTIFICATION }, ADMIN);

      expect(events.recordManualEvent.mock.calls[0][1].occurredAt).toEqual(future);
    });

    it('deve lançar 409 EVENT_ALREADY_REVERSED sem gravar quando o evento já foi estornado (estorno duplo)', async () => {
      // Arrange
      scoreEvents.findEventWithReversal.mockResolvedValue(
        original({ reversalEventId: 303 }),
      );

      // Act
      const act = service.revert(
        { eventId: 251, justification: JUSTIFICATION },
        ADMIN,
      );

      // Assert
      await expect(act).rejects.toBeInstanceOf(ConflictError);
      await expect(act).rejects.toMatchObject({
        code: 'EVENT_ALREADY_REVERSED',
        details: { eventId: 251, reversalEventId: 303 },
      });
      expect(events.recordManualEvent).not.toHaveBeenCalled();
      expect(audit.create).not.toHaveBeenCalled();
    });

    it('deve lançar 422 CANNOT_REVERSE_REVERSAL sem gravar quando o evento é um estorno', async () => {
      scoreEvents.findEventWithReversal.mockResolvedValue(
        original({ eventType: 'REVERSAL', points: -10, reversedEventId: 100 }),
      );

      await expect(
        service.revert({ eventId: 251, justification: JUSTIFICATION }, ADMIN),
      ).rejects.toMatchObject({ code: 'CANNOT_REVERSE_REVERSAL' });
      expect(events.recordManualEvent).not.toHaveBeenCalled();
    });

    it('deve lançar 404 SCORE_EVENT_NOT_FOUND quando o evento não existe', async () => {
      scoreEvents.findEventWithReversal.mockResolvedValue(null);

      await expect(
        service.revert({ eventId: 999, justification: JUSTIFICATION }, ADMIN),
      ).rejects.toMatchObject({ code: 'SCORE_EVENT_NOT_FOUND' });
    });

    it('deve rejeitar sem abrir transação quando a justificativa está ausente', async () => {
      await expect(
        service.revert(
          { eventId: 251, justification: undefined as unknown as string },
          ADMIN,
        ),
      ).rejects.toMatchObject({ code: 'INVALID_JUSTIFICATION' });
      expect(runner.run).not.toHaveBeenCalled();
    });

    it('deve propagar o erro do banco quando outra transação estornou o mesmo evento (corrida)', async () => {
      // Arrange: a checagem prévia passou, mas o UNIQUE do banco barrou
      scoreEvents.findEventWithReversal.mockResolvedValue(original());
      const uniqueViolation = Object.assign(new Error('P2002'), { code: 'P2002' });
      events.recordManualEvent.mockRejectedValue(uniqueViolation);

      // Act / Assert
      await expect(
        service.revert({ eventId: 251, justification: JUSTIFICATION }, ADMIN),
      ).rejects.toBe(uniqueViolation);
      expect(audit.create).not.toHaveBeenCalled();
    });

    it('deve logar ids do estorno quando concluído', async () => {
      scoreEvents.findEventWithReversal.mockResolvedValue(original());

      await service.revert({ eventId: 251, justification: JUSTIFICATION }, ADMIN);

      expect(logSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'admin.score_reverted',
          actorId: 31,
          scoreEventId: 900,
          reversedEventId: 251,
        }),
      );
    });
  });
});
