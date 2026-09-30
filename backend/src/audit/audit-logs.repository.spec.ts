import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import { AuditLogsRepository } from './audit-logs.repository';
import type { AuditEntry } from './audit.types';

const RECORDED_AT = new Date('2026-09-29T12:00:00.000Z');

function fakeClient() {
  return {
    auditLog: {
      create: jest.fn().mockResolvedValue({ id: 14 }),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
  };
}

const ENTRY: AuditEntry = {
  actorId: 31,
  action: 'SCORE_ADJUSTMENT',
  targetType: 'USER',
  targetId: 5,
  justification: 'Correção de pontos duplicados',
  payload: { scoreEventId: 302 },
};

describe('AuditLogsRepository', () => {
  let prisma: ReturnType<typeof fakeClient>;
  let tx: ReturnType<typeof fakeClient>;
  let repository: AuditLogsRepository;

  beforeEach(() => {
    prisma = fakeClient();
    tx = fakeClient();
    repository = new AuditLogsRepository(prisma as unknown as PrismaService);
  });

  it('deve inserir a auditoria na transação recebida quando registra uma ação', async () => {
    // Act
    const result = await repository.create(
      tx as unknown as TransactionContext,
      ENTRY,
      RECORDED_AT,
    );

    // Assert
    expect(result).toEqual({ id: 14 });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: { ...ENTRY, createdAt: RECORDED_AT },
      select: { id: true },
    });
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('deve gravar JSON null quando a entrada não tem payload', async () => {
    await repository.create(
      tx as unknown as TransactionContext,
      { ...ENTRY, payload: null },
      RECORDED_AT,
    );

    expect(tx.auditLog.create.mock.calls[0][0].data.payload).toBe(
      Prisma.JsonNull,
    );
  });

  it('deve aplicar filtros, ordem created_at DESC e paginação quando lista a auditoria', async () => {
    // Arrange
    const from = new Date('2026-09-01T00:00:00.000Z');
    const to = new Date('2026-10-01T00:00:00.000Z');
    prisma.auditLog.count.mockResolvedValue(3);

    // Act
    const result = await repository.findPage(
      { action: 'SCORE_REVERSAL', targetType: 'USER', targetId: 5, from, to },
      20,
      10,
    );

    // Assert
    const expectedWhere = {
      action: 'SCORE_REVERSAL',
      targetType: 'USER',
      targetId: 5,
      createdAt: { gte: from, lt: to },
    };
    expect(result).toEqual({ items: [], total: 3 });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expectedWhere,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 20,
        take: 10,
      }),
    );
    expect(prisma.auditLog.count).toHaveBeenCalledWith({ where: expectedWhere });
  });

  it('deve montar filtro vazio quando nenhum filtro é informado', async () => {
    await repository.findPage({}, 0, 20);

    expect(prisma.auditLog.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('deve filtrar só o início do intervalo quando apenas from é informado', async () => {
    const from = new Date('2026-09-01T00:00:00.000Z');

    await repository.findPage({ from }, 0, 20);

    expect(prisma.auditLog.findMany.mock.calls[0][0].where).toEqual({
      createdAt: { gte: from },
    });
  });

  it('não deve selecionar o e-mail do ator quando lista a auditoria', async () => {
    await repository.findPage({}, 0, 20);

    const { select } = prisma.auditLog.findMany.mock.calls[0][0];
    expect(select.actor).toEqual({ select: { id: true, name: true } });
  });
});
