import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedError } from '../common/errors/domain-errors';
import type { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import type { ResolvedJwtConfig } from './jwt.config';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
const CONFIG: ResolvedJwtConfig = {
  secret: SECRET,
  expiresInSeconds: 3600,
  ephemeralSecret: false,
};

function jwtService(secret = SECRET, expiresIn = 3600): JwtService {
  return new JwtService({
    secret,
    signOptions: { algorithm: 'HS256', expiresIn },
    verifyOptions: { algorithms: ['HS256'] },
  });
}

describe('AuthService', () => {
  let repository: jest.Mocked<
    Pick<AuthRepository, 'findLoginUser' | 'findLoginOptions'>
  >;
  let service: AuthService;
  let jwt: JwtService;

  beforeEach(() => {
    repository = { findLoginUser: jest.fn(), findLoginOptions: jest.fn() };
    jwt = jwtService();
    service = new AuthService(
      repository as unknown as AuthRepository,
      jwt,
      CONFIG,
    );
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('listLoginOptions', () => {
    it('deve devolver os usuários do repository na ordem recebida quando lista as opções do login mock', async () => {
      // Arrange
      const options = [
        {
          id: 31,
          name: 'Administrador',
          department: 'TI',
          role: 'ADMIN' as const,
        },
        {
          id: 7,
          name: 'Débora Martins',
          department: 'RH',
          role: 'USER' as const,
        },
      ];
      repository.findLoginOptions.mockResolvedValue(options);

      // Act
      const result = await service.listLoginOptions();

      // Assert
      expect(result).toEqual(options);
      expect(repository.findLoginOptions).toHaveBeenCalledTimes(1);
    });

    it('deve devolver lista vazia quando não há usuários', async () => {
      repository.findLoginOptions.mockResolvedValue([]);

      await expect(service.listLoginOptions()).resolves.toEqual([]);
    });
  });

  describe('login', () => {
    it('deve devolver JWT com sub e role quando o usuário existe', async () => {
      // Arrange
      repository.findLoginUser.mockResolvedValue({
        id: 31,
        name: 'Admin',
        role: 'ADMIN',
      });

      // Act
      const result = await service.login(31);

      // Assert
      expect(result).toMatchObject({
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: { id: 31, name: 'Admin', role: 'ADMIN' },
      });
      const payload = await jwt.verifyAsync<Record<string, unknown>>(
        result.accessToken,
      );
      expect(payload).toMatchObject({ sub: '31', role: 'ADMIN' });
      expect(payload.exp).toBe((payload.iat as number) + 3600);
    });

    it('não deve incluir e-mail nem nome no token quando faz login', async () => {
      repository.findLoginUser.mockResolvedValue({
        id: 5,
        name: 'Rafael Castro',
        role: 'USER',
      });

      const { accessToken } = await service.login(5);

      const payload =
        await jwt.verifyAsync<Record<string, unknown>>(accessToken);
      expect(Object.keys(payload).sort()).toEqual([
        'exp',
        'iat',
        'role',
        'sub',
      ]);
    });

    it('deve lançar 401 INVALID_CREDENTIALS quando o usuário não existe', async () => {
      repository.findLoginUser.mockResolvedValue(null);

      const act = service.login(999);

      await expect(act).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(act).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });
  });

  describe('verifyAccessToken', () => {
    it('deve devolver id numérico e papel quando o token é válido', async () => {
      const token = await jwt.signAsync({ sub: '7', role: 'USER' });

      await expect(service.verifyAccessToken(token)).resolves.toEqual({
        id: 7,
        role: 'USER',
      });
    });

    it('deve lançar INVALID_TOKEN quando a assinatura é de outro segredo', async () => {
      const token = await jwtService(
        'outro-segredo-qualquer-bem-comprido',
      ).signAsync({ sub: '7', role: 'ADMIN' });

      await expect(service.verifyAccessToken(token)).rejects.toMatchObject({
        code: 'INVALID_TOKEN',
      });
    });

    it('deve lançar TOKEN_EXPIRED quando o token expirou', async () => {
      // Arrange: token emitido há 2 horas com validade de 1 hora
      const iat = Math.floor(Date.now() / 1000) - 7200;
      const token = await jwt.signAsync({ sub: '7', role: 'USER', iat });

      // Act / Assert
      await expect(service.verifyAccessToken(token)).rejects.toMatchObject({
        code: 'TOKEN_EXPIRED',
      });
    });

    it('deve lançar INVALID_TOKEN quando o token não é um JWT', async () => {
      await expect(service.verifyAccessToken('abc.def')).rejects.toMatchObject({
        code: 'INVALID_TOKEN',
      });
    });

    it('deve rejeitar token sem assinatura quando o algoritmo é none', async () => {
      const header = Buffer.from('{"alg":"none","typ":"JWT"}').toString(
        'base64url',
      );
      const body = Buffer.from('{"sub":"31","role":"ADMIN"}').toString(
        'base64url',
      );

      await expect(
        service.verifyAccessToken(`${header}.${body}.`),
      ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    });

    it.each([
      [{ sub: 7, role: 'USER' }],
      [{ sub: 'abc', role: 'USER' }],
      [{ sub: '0', role: 'USER' }],
      [{ sub: '7', role: 'ROOT' }],
      [{ role: 'ADMIN' }],
    ])(
      'deve lançar INVALID_TOKEN quando as claims são inválidas (%p)',
      async (claims) => {
        const token = await jwt.signAsync(claims);

        await expect(service.verifyAccessToken(token)).rejects.toMatchObject({
          code: 'INVALID_TOKEN',
        });
      },
    );
  });
});
