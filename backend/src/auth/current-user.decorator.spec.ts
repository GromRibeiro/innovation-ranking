import { UnauthorizedException } from '@nestjs/common';
import { httpContext } from './auth.test-utils';
import { currentUserFromContext } from './current-user.decorator';

describe('currentUserFromContext', () => {
  it('deve devolver o usuário anexado pelo guard quando a requisição está autenticada', () => {
    const user = { id: 7, role: 'USER' as const };

    expect(currentUserFromContext(httpContext({ user }))).toBe(user);
  });

  it('deve lançar 401 quando a rota não passou pelo JwtAuthGuard', () => {
    expect(() => currentUserFromContext(httpContext({}))).toThrow(
      UnauthorizedException,
    );
  });
});
