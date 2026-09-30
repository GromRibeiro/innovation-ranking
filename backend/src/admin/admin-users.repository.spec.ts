import { sqlOf, sqlParams } from '../common/testing/sql.test-utils';
import type { PrismaService } from '../prisma/prisma.service';
import { AdminUsersRepository } from './admin-users.repository';

describe('AdminUsersRepository', () => {
  const row = {
    id: 7,
    name: 'Débora Martins',
    email: 'debora.martins@empresa.com',
    department: 'Recursos Humanos',
    role: 'USER',
    totalPoints: 320,
  };

  function setup(total: number | null = 1) {
    const $queryRaw = jest
      .fn()
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce(total === null ? [] : [{ total }]);
    const prisma = { $queryRaw };
    return {
      prisma,
      repository: new AdminUsersRepository(prisma as unknown as PrismaService),
    };
  }

  it('deve devolver itens e total quando lista uma página', async () => {
    // Arrange
    const { repository } = setup(31);

    // Act
    const result = await repository.findPage(null, 20, 10);

    // Assert
    expect(result).toEqual({ items: [row], total: 31 });
  });

  it('deve somar o agregado mensal, ordenar por nome pt-BR e paginar quando lista sem busca', async () => {
    // Arrange
    const { prisma, repository } = setup();

    // Act
    await repository.findPage(null, 20, 10);

    // Assert
    const sql = sqlOf(prisma.$queryRaw, 0);
    expect(sql).toContain(
      'COALESCE(s."total_points", 0)::int AS "totalPoints"',
    );
    expect(sql).toContain('SUM(m."total_points")');
    expect(sql).toContain('ORDER BY u."name" COLLATE "pt-BR-x-icu", u."id"');
    expect(sql).not.toContain('WHERE');
    expect(sqlParams(prisma.$queryRaw, 0)).toEqual([20, 10]);
    expect(sqlOf(prisma.$queryRaw, 1)).not.toContain('WHERE');
  });

  it('deve filtrar nome, e-mail e departamento sem acento nas duas consultas quando há padrão de busca', async () => {
    // Arrange
    const { prisma, repository } = setup();

    // Act
    await repository.findPage('%debora%', 0, 20);

    // Assert
    for (const call of [0, 1]) {
      const sql = sqlOf(prisma.$queryRaw, call);
      expect(sql).toContain('WHERE translate(lower(u."name"), ?, ?) LIKE ?');
      expect(sql).toContain('OR translate(lower(u."email"), ?, ?) LIKE ?');
      expect(sql).toContain('OR translate(lower(u."department"), ?, ?) LIKE ?');
      expect(sqlParams(prisma.$queryRaw, call)).toContain('%debora%');
    }
  });

  it('deve devolver total zero quando a contagem não retorna linhas', async () => {
    const { repository } = setup(null);

    const result = await repository.findPage(null, 0, 20);

    expect(result.total).toBe(0);
  });
});
