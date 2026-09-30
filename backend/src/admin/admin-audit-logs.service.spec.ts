import type { AuditLogsRepository } from '../audit/audit-logs.repository';
import { InvalidRequestError } from '../common/errors/domain-errors';
import { AdminAuditLogsService } from './admin-audit-logs.service';

describe('AdminAuditLogsService', () => {
  let repository: { findPage: jest.Mock };
  let service: AdminAuditLogsService;

  beforeEach(() => {
    repository = {
      findPage: jest.fn().mockResolvedValue({ items: [{ id: 1 }], total: 45 }),
    };
    service = new AdminAuditLogsService(
      repository as unknown as AuditLogsRepository,
    );
  });

  it('deve repassar filtros e paginação e montar a página quando lista a auditoria', async () => {
    // Arrange
    const from = new Date('2026-09-01T00:00:00.000Z');
    const to = new Date('2026-10-01T00:00:00.000Z');

    // Act
    const result = await service.list({
      action: 'SCORE_ADJUSTMENT',
      targetType: 'USER',
      targetId: 5,
      from,
      to,
      page: 2,
      pageSize: 20,
    });

    // Assert
    expect(repository.findPage).toHaveBeenCalledWith(
      { action: 'SCORE_ADJUSTMENT', targetType: 'USER', targetId: 5, from, to },
      20,
      20,
    );
    expect(result).toEqual({
      items: [{ id: 1 }],
      page: 2,
      pageSize: 20,
      total: 45,
      totalPages: 3,
    });
  });

  it('deve usar a primeira página com 20 itens quando nada é informado', async () => {
    await service.list({});

    expect(repository.findPage).toHaveBeenCalledWith(
      expect.any(Object),
      0,
      20,
    );
  });

  it('deve lançar TARGET_TYPE_REQUIRED quando targetId vem sem targetType', async () => {
    await expect(service.list({ targetId: 5 })).rejects.toMatchObject({
      code: 'TARGET_TYPE_REQUIRED',
    });
    expect(repository.findPage).not.toHaveBeenCalled();
  });

  it('deve lançar INVALID_DATE_RANGE quando from não é anterior a to', async () => {
    const date = new Date('2026-09-01T00:00:00.000Z');

    await expect(service.list({ from: date, to: date })).rejects.toBeInstanceOf(
      InvalidRequestError,
    );
  });
});
