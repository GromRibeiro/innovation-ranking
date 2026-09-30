import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from './auth.types';
import { ROLES_KEY } from './roles.decorator';
import { authenticationRequired, type RequestWithUser } from './request-user';

/**
 * Autoriza pelo papel do usuário autenticado (roda depois do JwtAuthGuard).
 * Rota sem @Roles() → liberada para qualquer autenticado. Papel fora da
 * lista → 403.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (!user) throw authenticationRequired();
    if (!required.includes(user.role)) {
      throw new ForbiddenException({
        message: 'Acesso restrito a administradores.',
        code: 'FORBIDDEN_ROLE',
        details: { requiredRoles: required },
      });
    }
    return true;
  }
}
