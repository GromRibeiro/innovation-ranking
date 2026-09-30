export const USER_ROLES = ['USER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Usuário autenticado, anexado à requisição pelo JwtAuthGuard. Só id e papel. */
export interface AuthenticatedUser {
  id: number;
  role: UserRole;
}

/** Claims do access token (JWT HS256). `sub` é string conforme a RFC 7519. */
export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

export interface LoginUser {
  id: number;
  name: string;
  role: UserRole;
}

/**
 * Opção do seletor de usuário do login MOCK. Sem e-mail (dado pessoal): só o
 * necessário para escolher com quem entrar.
 */
export interface LoginOption {
  id: number;
  name: string;
  department: string;
  role: UserRole;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  /** Validade do token em segundos. */
  expiresIn: number;
  user: LoginUser;
}
