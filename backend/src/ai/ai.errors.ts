import type { AiFailureReason, AiProviderName } from './ai.types';

/**
 * Falha de um provider de IA. A mensagem nunca inclui o conteúdo da ideia nem
 * a resposta do modelo: só o motivo normalizado e o status HTTP (se houver).
 */
export class AiProviderError extends Error {
  constructor(
    readonly provider: AiProviderName,
    readonly reason: AiFailureReason,
    readonly status?: number,
  ) {
    super(
      `Provider de IA "${provider}" falhou: ${reason}${status !== undefined ? ` (HTTP ${status})` : ''}.`,
    );
    this.name = 'AiProviderError';
  }
}

/** Campos seguros para log de qualquer erro vindo de um provider. */
export function describeAiError(error: unknown): {
  errorType: string;
  reason?: AiFailureReason;
  status?: number;
} {
  if (error instanceof AiProviderError) {
    return {
      errorType: error.name,
      reason: error.reason,
      ...(error.status !== undefined ? { status: error.status } : {}),
    };
  }
  return { errorType: error instanceof Error ? error.name : typeof error };
}
