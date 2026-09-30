import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedUser } from './auth.types';
import { authenticationRequired, type RequestWithUser } from './request-user';

/** Extrai o usuário autenticado; 401 se a rota esqueceu o JwtAuthGuard. */
export function currentUserFromContext(
  context: ExecutionContext,
): AuthenticatedUser {
  const { user } = context.switchToHttp().getRequest<RequestWithUser>();
  if (!user) throw authenticationRequired();
  return user;
}

/** Usuário autenticado ({ id, role }) — exige JwtAuthGuard na rota. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    currentUserFromContext(context),
);
