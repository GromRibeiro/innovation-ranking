import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthService } from './auth.service';
import { authenticationRequired, type RequestWithUser } from './request-user';

/**
 * Exige `Authorization: Bearer <jwt>` válido e anexa `request.user`
 * ({ id, role }). Sem token ou token inválido/expirado → 401.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) throw authenticationRequired();
    request.user = await this.auth.verifyAccessToken(token);
    return true;
  }
}

export function extractBearerToken(
  header: string | string[] | undefined,
): string | null {
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match ? match[1] : null;
}
