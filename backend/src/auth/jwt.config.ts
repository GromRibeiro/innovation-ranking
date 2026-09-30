import { randomBytes } from 'node:crypto';

/** Token de injeção da configuração resolvida (ResolvedJwtConfig). */
export const JWT_CONFIG = Symbol('JWT_CONFIG');

export const DEFAULT_JWT_EXPIRES_IN_SECONDS = 3600;
export const MIN_JWT_EXPIRES_IN_SECONDS = 60;
export const MAX_JWT_EXPIRES_IN_SECONDS = 7 * 24 * 3600;
const MIN_RECOMMENDED_SECRET_LENGTH = 32;

/** Valores de exemplo dos arquivos .env.example: aceitos, mas com aviso. */
const PLACEHOLDER_SECRETS = new Set([
  'change-me',
  'troque-este-segredo',
  'troque-este-segredo-por-32-bytes-aleatorios',
]);
/** Qualquer valor com estes prefixos também é tratado como exemplo. */
const PLACEHOLDER_PREFIXES = ['troque-', 'change-me', 'changeme'];

/**
 * true quando o segredo é um valor de exemplo dos .env.example (lista fixa ou
 * prefixos "troque-"/"change-me", sem diferenciar maiúsculas).
 */
export function isPlaceholderSecret(secret: string): boolean {
  const normalized = secret.trim().toLowerCase();
  return (
    PLACEHOLDER_SECRETS.has(normalized) ||
    PLACEHOLDER_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  );
}

export interface JwtEnvironment {
  nodeEnv?: string;
  secret?: string;
  expiresInSeconds?: string;
}

export interface ResolvedJwtConfig {
  secret: string;
  expiresInSeconds: number;
  /** true quando o segredo foi gerado em memória (somente fora de produção). */
  ephemeralSecret: boolean;
}

/**
 * Resolve a configuração do JWT a partir do ambiente, sem segredo hardcoded:
 * - produção (NODE_ENV=production) sem JWT_SECRET: falha no boot;
 * - desenvolvimento/teste sem JWT_SECRET: gera um segredo aleatório em memória
 *   (tokens deixam de valer a cada reinício) e emite um aviso;
 * - segredo de exemplo (placeholder dos .env.example) ou curto: aceito, com
 *   aviso — inclusive em produção (o .env.example da demo precisa subir de
 *   primeira com `docker compose up`). O valor nunca entra na mensagem.
 */
export function resolveJwtConfig(
  env: JwtEnvironment,
  warn: (message: string) => void,
): ResolvedJwtConfig {
  const expiresInSeconds = parseExpiresIn(env.expiresInSeconds);
  const secret = env.secret?.trim();

  if (!secret) {
    if (env.nodeEnv === 'production') {
      throw new Error(
        'JWT_SECRET não definida. Em produção o segredo do JWT é obrigatório (veja backend/.env.example).',
      );
    }
    warn(
      'JWT_SECRET não definida: usando segredo aleatório em memória (apenas desenvolvimento). Tokens deixam de valer ao reiniciar.',
    );
    return {
      secret: randomBytes(32).toString('hex'),
      expiresInSeconds,
      ephemeralSecret: true,
    };
  }

  if (isPlaceholderSecret(secret)) {
    warn(
      'JWT_SECRET fraca: é o valor de exemplo do .env.example (placeholder). Aceita apenas para demonstração; troque por um segredo aleatório antes de qualquer uso real.',
    );
  } else if (secret.length < MIN_RECOMMENDED_SECRET_LENGTH) {
    warn(
      `JWT_SECRET fraca (menos de ${MIN_RECOMMENDED_SECRET_LENGTH} caracteres). Troque antes de qualquer uso real.`,
    );
  }
  return { secret, expiresInSeconds, ephemeralSecret: false };
}

function parseExpiresIn(raw: string | undefined): number {
  const trimmed = raw?.trim() ?? '';
  if (trimmed === '') return DEFAULT_JWT_EXPIRES_IN_SECONDS;
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (
    !Number.isSafeInteger(value) ||
    value < MIN_JWT_EXPIRES_IN_SECONDS ||
    value > MAX_JWT_EXPIRES_IN_SECONDS
  ) {
    throw new Error(
      `JWT_EXPIRES_IN_SECONDS inválida: use um inteiro entre ${MIN_JWT_EXPIRES_IN_SECONDS} e ${MAX_JWT_EXPIRES_IN_SECONDS}.`,
    );
  }
  return value;
}
