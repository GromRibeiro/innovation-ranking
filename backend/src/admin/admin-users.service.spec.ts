import type { AdminUsersRepository } from './admin-users.repository';
import { AdminUsersService } from './admin-users.service';
import type { AdminUserSummary } from './admin.types';

const DEBORA: AdminUserSummary = {
  id: 7,
  name: 'Débora Martins',
  email: 'debora.martins@empresa.com',
  department: 'Recursos Humanos',
  role: 'USER',
  totalPoints: 320,
};

describe('AdminUsersService', () => {
  let repository: jest.Mocked<Pick<AdminUsersRepository, 'findPage'>>;
  let service: AdminUsersService;

  beforeEach(() => {
    repository = {
      findPage: jest.fn().mockResolvedValue({ items: [DEBORA], total: 31 }),
    };
    service = new AdminUsersService(
      repository as unknown as AdminUsersRepository,
    );
  });

  it('deve montar a página com itens e totais quando lista com paginação', async () => {
    // Act
    const result = await service.list({ page: 2, pageSize: 10 });

    // Assert
    expect(result).toEqual({
      items: [DEBORA],
      page: 2,
      pageSize: 10,
      total: 31,
      totalPages: 4,
    });
    expect(repository.findPage).toHaveBeenCalledWith(null, 10, 10);
  });

  it('deve usar a primeira página com 20 itens quando a paginação não é informada', async () => {
    await service.list({});

    expect(repository.findPage).toHaveBeenCalledWith(null, 0, 20);
  });

  it('deve enviar padrão minúsculo e sem acento quando a busca tem maiúsculas e acentos', async () => {
    await service.list({ search: '  DÉBORA ' });

    expect(repository.findPage).toHaveBeenCalledWith('%debora%', 0, 20);
  });

  it('deve escapar curingas do LIKE quando a busca contém % ou _', async () => {
    await service.list({ search: '100%_' });

    expect(repository.findPage).toHaveBeenCalledWith('%100\\%\\_%', 0, 20);
  });

  it('deve listar todos sem filtro quando a busca é só espaços', async () => {
    await service.list({ search: '   ' });

    expect(repository.findPage).toHaveBeenCalledWith(null, 0, 20);
  });

  it('deve devolver página vazia com zero páginas quando nenhum usuário corresponde', async () => {
    // Arrange
    repository.findPage.mockResolvedValue({ items: [], total: 0 });

    // Act
    const result = await service.list({ search: 'inexistente' });

    // Assert
    expect(result).toEqual({
      items: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    });
  });
});
