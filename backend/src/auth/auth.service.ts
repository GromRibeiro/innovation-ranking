import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedError } from '../common/errors/domain-errors';
import { MAX_INT4 } from '../common/validation/validation.constants';
import { AuthRepository } from './auth.repository';
import {
  USER_ROLES,
  type AccessTokenPayload,
  type AuthenticatedUser,
  type LoginOption,
  type LoginResult,
  type UserRole,
} from './auth.types';
import { JWT_CONFIG, type ResolvedJwtConfig } from './jwt.config';

/**
 * Autenticação MOCK: o login recebe apenas o id de um usuário existente, sem
 * senha. Serve para demonstrar o controle de acesso (USER x ADMIN) com um JWT
 * real. Em produção seria substituído por SSO/OIDC corporativo (ou senha com
 * hash + rate limit), com refresh token e revogação.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: AuthRepository,
    private readonly jwt: JwtService,
    @Inject(JWT_CONFIG) private readonly config: ResolvedJwtConfig,
  ) {}

  /**
   * Usuários disponíveis no seletor do login MOCK (id, nome, departamento e
   * papel; sem e-mail), ordenados por nome em pt-BR. Existe somente porque o
   * login é simulado: com SSO/OIDC em produção, esta listagem pública seria
   * removida (ela revela quem são os usuários e os administradores).
   */
  listLoginOptions(): Promise<LoginOption[]> {
    return this.users.findLoginOptions();
  }

  /** @throws UnauthorizedError quando o usuário não existe. */
  async login(userId: number): Promise<LoginResult> {
    const user = await this.users.findLoginUser(userId);
    if (!user) {
      this.logger.warn({ event: 'auth.login_failed', userId });
      throw new UnauthorizedError(
        'Usuário não encontrado para login.',
        'INVALID_CREDENTIALS',
      );
    }
    const payload: AccessTokenPayload = {
      sub: String(user.id),
      role: user.role,
    };
    const accessToken = await this.jwt.signAsync(payload);
    this.logger.log({ event: 'auth.login', userId: user.id, role: user.role });
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.config.expiresInSeconds,
      user: { id: user.id, name: user.name, role: user.role },
    };
  }

  /**
   * Valida assinatura, algoritmo, expiração e formato das claims.
   * @throws UnauthorizedError quando o token é inválido ou expirou.
   */
  async verifyAccessToken(token: string): Promise<AuthenticatedUser> {
    let payload: unknown;
    try {
      payload = await this.jwt.verifyAsync<object>(token);
    } catch (error) {
      const expired =
        error instanceof Error && error.name === 'TokenExpiredError';
      throw new UnauthorizedError(
        expired ? 'Sessão expirada. Faça login novamente.' : 'Token inválido.',
        expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      );
    }
    return toAuthenticatedUser(payload);
  }
}

function toAuthenticatedUser(payload: unknown): AuthenticatedUser {
  const { sub, role } = (payload ?? {}) as { sub?: unknown; role?: unknown };
  const id =
    typeof sub === 'string' && /^\d+$/.test(sub) ? Number(sub) : Number.NaN;
  const validRole = (USER_ROLES as readonly unknown[]).includes(role);
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_INT4 || !validRole) {
    throw new UnauthorizedError('Token inválido.', 'INVALID_TOKEN');
  }
  return { id, role: role as UserRole };
}
