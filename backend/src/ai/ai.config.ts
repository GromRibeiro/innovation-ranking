import type { ResolvedAiConfig } from './ai.types';

export const DEFAULT_AI_MODEL = 'claude-opus-5-5';
export const DEFAULT_AI_TIMEOUT_MS = 10_000;
export const MIN_AI_TIMEOUT_MS = 1_000;
export const MAX_AI_TIMEOUT_MS = 120_000;
/** Uma nova tentativa no máximo: o fallback heurístico cobre o resto. */
export const AI_MAX_RETRIES = 1;
/** Folga para o thinking adaptativo; as respostas em si são curtas. */
export const AI_MAX_TOKENS = 2048;
export const DEFAULT_AI_REPROCESS_LIMIT = 50;
export const MAX_AI_REPROCESS_LIMIT = 1_000;
export const DEFAULT_INSIGHTS_CACHE_TTL_MS = 10 * 60 * 1000;
export const MAX_INSIGHTS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Variáveis de ambiente lidas pelo módulo (todas opcionais). */
export interface AiEnvironment {
  apiKey?: string;
  model?: string;
  timeoutMs?: string;
  reprocessLimit?: string;
  insightsCacheTtlMs?: string;
}

/**
 * Resolve a configuração de IA. Nunca impede o boot: valores inválidos geram
 * aviso e caem no padrão (a aplicação precisa funcionar 100% sem IA).
 * Chave ausente ou vazia → `apiKey: null` (somente heurístico).
 */
export function resolveAiConfig(
  env: AiEnvironment,
  warn: (message: string) => void,
): ResolvedAiConfig {
  const apiKey = env.apiKey?.trim() ?? '';
  const model = env.model?.trim() ?? '';
  return {
    apiKey: apiKey === '' ? null : apiKey,
    model: model === '' ? DEFAULT_AI_MODEL : model,
    timeoutMs: parseIntInRange(
      'AI_TIMEOUT_MS',
      env.timeoutMs,
      DEFAULT_AI_TIMEOUT_MS,
      MIN_AI_TIMEOUT_MS,
      MAX_AI_TIMEOUT_MS,
      warn,
    ),
    maxRetries: AI_MAX_RETRIES,
    maxTokens: AI_MAX_TOKENS,
    reprocessLimit: parseIntInRange(
      'AI_REPROCESS_LIMIT',
      env.reprocessLimit,
      DEFAULT_AI_REPROCESS_LIMIT,
      0,
      MAX_AI_REPROCESS_LIMIT,
      warn,
    ),
    insightsCacheTtlMs: parseIntInRange(
      'AI_INSIGHTS_CACHE_TTL_MS',
      env.insightsCacheTtlMs,
      DEFAULT_INSIGHTS_CACHE_TTL_MS,
      0,
      MAX_INSIGHTS_CACHE_TTL_MS,
      warn,
    ),
  };
}

function parseIntInRange(
  name: string,
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
  warn: (message: string) => void,
): number {
  const trimmed = raw?.trim() ?? '';
  if (trimmed === '') return fallback;
  const value = /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    warn(
      `${name} inválida: use um inteiro entre ${min} e ${max}. Usando o padrão ${fallback}.`,
    );
    return fallback;
  }
  return value;
}
