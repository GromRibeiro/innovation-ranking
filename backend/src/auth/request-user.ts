import { UnauthorizedException } from '@nestjs/common';
import type { AuthenticatedUser } from './auth.types';

/** Requisição após o JwtAuthGuard (tipo mínimo, sem depender do Express). */
export interface RequestWithUser {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

export function authenticationRequired(): UnauthorizedException {
  return new UnauthorizedException({
    message: 'Autenticação necessária.',
    code: 'AUTHENTICATION_REQUIRED',
  });
}
