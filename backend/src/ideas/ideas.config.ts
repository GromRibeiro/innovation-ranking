/** Token de injeção da configuração resolvida do módulo de ideias. */
export const IDEAS_CONFIG = Symbol('IDEAS_CONFIG');

export interface IdeasEnvironment {
  /** IDEA_SELF_REVIEW: "true" | "false" (vazio/ausente → false). */
  selfReview?: string;
}

export interface ResolvedIdeasConfig {
  /**
   * Simulação do fluxo de avaliação: quando true, o autor (USER) pode avançar
   * as próprias ideias (aprovar/implementar/rejeitar). Quando false (padrão,
   * seguro), somente ADMIN muda status, com justificativa e auditoria.
   */
  selfReview: boolean;
}

const TRUE_VALUES = new Set(['true', '1', 'yes', 'on']);
const FALSE_VALUES = new Set(['false', '0', 'no', 'off']);

/**
 * Resolve IDEA_SELF_REVIEW. Seguro por padrão: ausente, vazio ou inválido →
 * `false` (valor inválido gera aviso, sem impedir o boot).
 */
export function resolveIdeasConfig(
  env: IdeasEnvironment,
  warn: (message: string) => void,
): ResolvedIdeasConfig {
  const raw = env.selfReview?.trim().toLowerCase() ?? '';
  if (raw === '') return { selfReview: false };
  if (TRUE_VALUES.has(raw)) return { selfReview: true };
  if (FALSE_VALUES.has(raw)) return { selfReview: false };
  warn(
    'IDEA_SELF_REVIEW inválida: use "true" ou "false". Usando o padrão false (somente ADMIN avança ideias).',
  );
  return { selfReview: false };
}
