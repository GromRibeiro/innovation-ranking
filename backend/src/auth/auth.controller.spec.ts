import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';

describe('AuthController', () => {
  it('deve delegar o login ao service com o userId do body quando recebe POST /auth/login', async () => {
    // Arrange
    const result = { accessToken: 't', tokenType: 'Bearer', expiresIn: 60 };
    const service = { login: jest.fn().mockResolvedValue(result) };
    const controller = new AuthController(service as unknown as AuthService);

    // Act
    const response = await controller.login({ userId: 5 });

    // Assert
    expect(service.login).toHaveBeenCalledWith(5);
    expect(response).toBe(result);
  });

  it('deve devolver as opções do service quando recebe GET /auth/users', async () => {
    // Arrange
    const options = [{ id: 1, name: 'Ana', department: 'TI', role: 'USER' }];
    const service = { listLoginOptions: jest.fn().mockResolvedValue(options) };
    const controller = new AuthController(service as unknown as AuthService);

    // Act
    const response = await controller.listLoginOptions();

    // Assert
    expect(response).toBe(options);
    expect(service.listLoginOptions).toHaveBeenCalledTimes(1);
  });
});
