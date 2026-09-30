import { Reflector } from '@nestjs/core';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ROLES_KEY } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AdminAuditLogsService } from './admin-audit-logs.service';
import type { AdminScoresService } from './admin-scores.service';
import type { AdminScoringRulesService } from './admin-scoring-rules.service';
import type { AdminUsersService } from './admin-users.service';
import { AdminController } from './admin.controller';

const ADMIN = { id: 31, role: 'ADMIN' as const };
const JUSTIFICATION = 'Justificativa suficientemente longa';

describe('AdminController', () => {
  function setup() {
    const scores = {
      adjust: jest.fn().mockResolvedValue({ auditLogId: 1 }),
      revert: jest.fn().mockResolvedValue({ auditLogId: 2 }),
    };
    const rules = {
      list: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({ changed: true }),
    };
    const auditLogs = { list: jest.fn().mockResolvedValue({ items: [] }) };
    const users = { list: jest.fn().mockResolvedValue({ items: [] }) };
    const controller = new AdminController(
      scores as unknown as AdminScoresService,
      rules as unknown as AdminScoringRulesService,
      auditLogs as unknown as AdminAuditLogsService,
      users as unknown as AdminUsersService,
    );
    return { scores, rules, auditLogs, users, controller };
  }

  it('deve proteger todas as rotas com JwtAuthGuard, RolesGuard e papel ADMIN', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, AdminController);
    const roles = new Reflector().get(ROLES_KEY, AdminController);

    expect(guards).toEqual([JwtAuthGuard, RolesGuard]);
    expect(roles).toEqual(['ADMIN']);
  });

  it('deve usar o admin do token como ator quando ajusta pontos', async () => {
    const { scores, controller } = setup();

    await controller.adjustScore(
      5,
      { points: -25, justification: JUSTIFICATION },
      ADMIN,
    );

    expect(scores.adjust).toHaveBeenCalledWith(
      { userId: 5, points: -25, justification: JUSTIFICATION },
      ADMIN,
    );
  });

  it('deve repassar o id do evento e a justificativa quando estorna', async () => {
    const { scores, controller } = setup();

    await controller.revertEvent(251, { justification: JUSTIFICATION }, ADMIN);

    expect(scores.revert).toHaveBeenCalledWith(
      { eventId: 251, justification: JUSTIFICATION },
      ADMIN,
    );
  });

  it('deve repassar o tipo da rota e o body quando altera um peso', async () => {
    const { rules, controller } = setup();

    await controller.updateScoringRule(
      'IDEA_IMPLEMENTED',
      { points: 250, justification: JUSTIFICATION },
      ADMIN,
    );

    expect(rules.update).toHaveBeenCalledWith(
      {
        eventType: 'IDEA_IMPLEMENTED',
        points: 250,
        justification: JUSTIFICATION,
      },
      ADMIN,
    );
  });

  it('deve listar as regras quando recebe GET scoring-rules', async () => {
    const { rules, controller } = setup();

    await expect(controller.listScoringRules()).resolves.toEqual([]);
    expect(rules.list).toHaveBeenCalledTimes(1);
  });

  it('deve repassar filtros e paginação quando lista a auditoria', async () => {
    const { auditLogs, controller } = setup();
    const from = new Date('2026-09-01T00:00:00.000Z');

    await controller.listAuditLogs({ action: 'SCORE_REVERSAL', from, page: 1 });

    expect(auditLogs.list).toHaveBeenCalledWith({
      action: 'SCORE_REVERSAL',
      targetType: undefined,
      targetId: undefined,
      from,
      to: undefined,
      page: 1,
      pageSize: undefined,
    });
  });

  it('deve repassar busca e paginação quando lista os usuários', async () => {
    // Arrange
    const { users, controller } = setup();

    // Act
    const result = await controller.listUsers({
      search: 'ana',
      page: 2,
      pageSize: 10,
    });

    // Assert
    expect(result).toEqual({ items: [] });
    expect(users.list).toHaveBeenCalledWith({
      search: 'ana',
      page: 2,
      pageSize: 10,
    });
  });
});
