import type { PrismaService } from '../prisma/prisma.service';
import { sqlOf } from '../common/testing/sql.test-utils';
import { AuthRepository } from './auth.repository';

describe('AuthRepository', () => {
  it('deve buscar somente id, nome e papel (sem e-mail) quando carrega o usuário do login', async () => {
    // Arrange
    const user = { id: 3, name: 'Mariana', role: 'USER' };
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
    const repository = new AuthRepository(prisma as unknown as PrismaService);

    // Act
    const result = await repository.findLoginUser(3);

    // Assert
    expect(result).toBe(user);
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 3 },
      select: { id: true, name: true, role: true },
    });
  });

  it('deve listar id, nome, departamento e papel sem e-mail ordenando por nome em pt-BR quando carrega as opções do login', async () => {
    // Arrange
    const rows = [{ id: 1, name: 'Ana', department: 'TI', role: 'USER' }];
    const prisma = { $queryRaw: jest.fn().mockResolvedValue(rows) };
    const repository = new AuthRepository(prisma as unknown as PrismaService);

    // Act
    const result = await repository.findLoginOptions();

    // Assert
    expect(result).toBe(rows);
    const sql = sqlOf(prisma.$queryRaw);
    expect(sql).toContain('u."department"');
    expect(sql).not.toMatch(/email/i);
    expect(sql).toContain('ORDER BY u."name" COLLATE "pt-BR-x-icu", u."id"');
  });
});
