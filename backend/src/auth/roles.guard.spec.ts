import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { httpContext } from './auth.test-utils';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

@Roles('ADMIN')
class AdminOnlyController {}

class OpenController {}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  // Handlers sem metadata própria: o papel vem do decorator da classe.
  const adminHandler = () => undefined;
  const openHandler = () => undefined;

  it('deve permitir quando o usuário tem o papel exigido pela classe', () => {
    const context = httpContext(
      { user: { id: 31, role: 'ADMIN' } },
      adminHandler,
      AdminOnlyController,
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('deve lançar 403 FORBIDDEN_ROLE quando o usuário comum acessa rota de admin', () => {
    // Arrange
    const context = httpContext(
      { user: { id: 5, role: 'USER' } },
      adminHandler,
      AdminOnlyController,
    );

    // Act
    const act = () => guard.canActivate(context);

    // Assert
    expect(act).toThrow(ForbiddenException);
    expect(act).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'FORBIDDEN_ROLE' }),
      }),
    );
  });

  it('deve lançar 401 quando a rota exige papel e não há usuário autenticado', () => {
    const context = httpContext({}, adminHandler, AdminOnlyController);

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('deve permitir quando a rota não declara @Roles', () => {
    const context = httpContext(
      { user: { id: 5, role: 'USER' } },
      openHandler,
      OpenController,
    );

    expect(guard.canActivate(context)).toBe(true);
  });
});
