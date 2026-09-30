import { Logger } from '@nestjs/common';
import type { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { Clock } from '../common/clock/clock';
import { ResourceNotFoundError } from '../common/errors/domain-errors';
import type {
  TransactionContext,
  TransactionRunner,
} from '../prisma/transaction';
import type { ScoringRulesRepository } from '../scoring/scoring-rules.repository';
import { ScoringService } from '../scoring/scoring.service';
import type { ScoringRuleDetails } from '../scoring/scoring.types';
import { AdminScoringRulesService } from './admin-scoring-rules.service';

const NOW = new Date('2026-09-29T12:00:00.000Z');
const TX = { __tx: true } as unknown as TransactionContext;
const ADMIN = { id: 31, role: 'ADMIN' as const };
const JUSTIFICATION = 'Incentivo trimestral para aprovações';

function details(points: number): ScoringRuleDetails {
  return {
    id: 2,
    eventType: 'IDEA_APPROVED',
    points,
    description: null,
    updatedAt: NOW,
    updatedBy: { id: 31, name: 'Admin' },
  };
}

describe('AdminScoringRulesService', () => {
  let rules: {
    findAllDetailed: jest.Mock;
    lockByEventType: jest.Mock;
    updatePoints: jest.Mock;
    findDetailedById: jest.Mock;
  };
  let audit: { create: jest.Mock };
  let runner: { run: jest.Mock };
  let service: AdminScoringRulesService;

  beforeEach(() => {
    rules = {
      findAllDetailed: jest.fn(),
      lockByEventType: jest
        .fn()
        .mockResolvedValue({ id: 2, eventType: 'IDEA_APPROVED', points: 50 }),
      updatePoints: jest.fn().mockResolvedValue(details(60)),
      findDetailedById: jest.fn().mockResolvedValue(details(50)),
    };
    audit = { create: jest.fn().mockResolvedValue({ id: 88 }) };
    runner = {
      run: jest.fn((work: (tx: TransactionContext) => Promise<unknown>) =>
        work(TX),
      ),
    };
    const clock: Clock = { now: () => NOW };
    service = new AdminScoringRulesService(
      runner as unknown as TransactionRunner,
      rules as unknown as ScoringRulesRepository,
      audit as unknown as AuditLogsRepository,
      new ScoringService(),
      clock,
    );
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('deve listar as regras do repositório quando consulta os pesos', async () => {
    rules.findAllDetailed.mockResolvedValue([details(50)]);

    await expect(service.list()).resolves.toEqual([details(50)]);
  });

  it('deve bloquear a regra, gravar o novo peso com o admin como autor e auditar anterior e novo quando o peso muda', async () => {
    // Act
    const result = await service.update(
      { eventType: 'IDEA_APPROVED', points: 60, justification: JUSTIFICATION },
      ADMIN,
    );

    // Assert
    expect(rules.lockByEventType).toHaveBeenCalledWith(TX, 'IDEA_APPROVED');
    expect(rules.updatePoints).toHaveBeenCalledWith(TX, {
      id: 2,
      points: 60,
      updatedById: 31,
      updatedAt: NOW,
    });
    expect(audit.create).toHaveBeenCalledWith(
      TX,
      {
        actorId: 31,
        action: 'SCORING_RULE_UPDATE',
        targetType: 'SCORING_RULE',
        targetId: 2,
        justification: JUSTIFICATION,
        payload: { eventType: 'IDEA_APPROVED', previousPoints: 50, newPoints: 60 },
      },
      NOW,
    );
    expect(result).toEqual({
      rule: details(60),
      previousPoints: 50,
      changed: true,
      auditLogId: 88,
    });
  });

  it('deve aceitar peso zero quando o admin desativa a pontuação do evento', async () => {
    await service.update(
      { eventType: 'IDEA_APPROVED', points: 0, justification: JUSTIFICATION },
      ADMIN,
    );

    expect(rules.updatePoints).toHaveBeenCalledWith(
      TX,
      expect.objectContaining({ points: 0 }),
    );
  });

  it('não deve gravar nem auditar quando o peso informado é igual ao vigente', async () => {
    const result = await service.update(
      { eventType: 'IDEA_APPROVED', points: 50, justification: JUSTIFICATION },
      ADMIN,
    );

    expect(result).toEqual({
      rule: details(50),
      previousPoints: 50,
      changed: false,
      auditLogId: null,
    });
    expect(rules.updatePoints).not.toHaveBeenCalled();
    expect(audit.create).not.toHaveBeenCalled();
  });

  it('deve lançar 404 quando a regra do tipo não existe', async () => {
    rules.lockByEventType.mockResolvedValue(null);

    await expect(
      service.update(
        { eventType: 'IDEA_APPROVED', points: 60, justification: JUSTIFICATION },
        ADMIN,
      ),
    ).rejects.toBeInstanceOf(ResourceNotFoundError);
    expect(audit.create).not.toHaveBeenCalled();
  });

  it.each([-1, 10_001])(
    'deve rejeitar sem abrir transação quando o peso é %p',
    async (points) => {
      await expect(
        service.update(
          { eventType: 'IDEA_APPROVED', points, justification: JUSTIFICATION },
          ADMIN,
        ),
      ).rejects.toMatchObject({ code: 'INVALID_RULE_POINTS' });
      expect(runner.run).not.toHaveBeenCalled();
    },
  );

  it('deve rejeitar sem abrir transação quando a justificativa é curta', async () => {
    await expect(
      service.update(
        { eventType: 'IDEA_APPROVED', points: 60, justification: 'curta' },
        ADMIN,
      ),
    ).rejects.toMatchObject({ code: 'INVALID_JUSTIFICATION' });
    expect(runner.run).not.toHaveBeenCalled();
  });
});
