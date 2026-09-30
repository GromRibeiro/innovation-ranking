import { UsersController } from './users.controller';
import type { UsersService } from './users.service';

describe('UsersController', () => {
  it('deve repassar id da rota, paginação e usuário autenticado ao service quando recebe GET /users/:id/history', async () => {
    // Arrange
    const history = { user: { id: 5 } };
    const service = { getHistory: jest.fn().mockResolvedValue(history) };
    const controller = new UsersController(service as unknown as UsersService);
    const requester = { id: 5, role: 'USER' as const };

    // Act
    const result = await controller.getHistory(5, { page: 2, pageSize: 10 }, requester);

    // Assert
    expect(result).toBe(history);
    expect(service.getHistory).toHaveBeenCalledWith(
      { userId: 5, page: 2, pageSize: 10 },
      requester,
    );
  });
});
