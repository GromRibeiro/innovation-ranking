import { UnauthorizedException } from '@nestjs/common';
import { UnauthorizedError } from '../common/errors/domain-errors';
import { httpContext } from './auth.test-utils';
import type { AuthService } from './auth.service';
import { JwtAuthGuard, extractBearerToken } from './jwt-auth.guard';
import type { RequestWithUser } from './request-user';

describe('JwtAuthGuard', () => {
  function setup() {
    const auth = { verifyAccessToken: jest.fn() };
    return { auth, guard: new JwtAuthGuard(auth as unknown as AuthService) };
  }

  it('deve anexar o usuário à requisição quando o Bearer token é válido', async () => {
    // Arrange
    const { auth, guard } = setup();
    auth.verifyAccessToken.mockResolvedValue({ id: 7, role: 'USER' });
    const request: Partial<RequestWithUser> = {
      headers: { authorization: 'Bearer abc.def.ghi' },
    };

    // Act
    const allowed = await guard.canActivate(httpContext(request));

    // Assert
    expect(allowed).toBe(true);
    expect(auth.verifyAccessToken).toHaveBeenCalledWith('abc.def.ghi');
    expect(request.user).toEqual({ id: 7, role: 'USER' });
  });

  it('deve lançar 401 AUTHENTICATION_REQUIRED quando não há header Authorization', async () => {
    const { auth, guard } = setup();

    const act = guard.canActivate(httpContext({ headers: {} }));

    await expect(act).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(act).rejects.toMatchObject({
      response: { code: 'AUTHENTICATION_REQUIRED' },
    });
    expect(auth.verifyAccessToken).not.toHaveBeenCalled();
  });

  it('deve propagar o 401 do service quando o token é inválido', async () => {
    const { auth, guard } = setup();
    auth.verifyAccessToken.mockRejectedValue(
      new UnauthorizedError('Token inválido.', 'INVALID_TOKEN'),
    );

    await expect(
      guard.canActivate(
        httpContext({ headers: { authorization: 'Bearer x' } }),
      ),
    ).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
  });
});

describe('extractBearerToken', () => {
  it.each([
    ['Bearer abc', 'abc'],
    ['bearer abc', 'abc'],
    ['Bearer   abc  ', 'abc'],
  ])('deve extrair o token quando o header é %p', (header, expected) => {
    expect(extractBearerToken(header)).toBe(expected);
  });

  it.each([
    [undefined],
    [''],
    ['Basic abc'],
    ['Bearer'],
    ['Bearer a b'],
    [['Bearer a', 'Bearer b']],
  ])('deve devolver null quando o header é %p', (header) => {
    expect(extractBearerToken(header)).toBeNull();
  });
});
