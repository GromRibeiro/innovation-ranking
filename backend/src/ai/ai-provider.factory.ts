import Anthropic from '@anthropic-ai/sdk';
import { ClaudeProvider, type ClaudeMessagesClient } from './claude.provider';
import { FallbackAiProvider } from './fallback.provider';
import type { AiProvider, ResolvedAiConfig } from './ai.types';

/** Cria o cliente oficial do SDK (timeout em ms, poucas novas tentativas). */
export function createAnthropicClient(
  config: ResolvedAiConfig,
): ClaudeMessagesClient {
  return new Anthropic({
    apiKey: config.apiKey ?? undefined,
    timeout: config.timeoutMs,
    maxRetries: config.maxRetries,
  });
}

/**
 * Seleção do provider:
 * - com AI_API_KEY não vazia → Claude com fallback heurístico;
 * - sem chave → somente o heurístico (nenhuma chamada de rede).
 * O log de boot informa o provider ativo e o modelo, nunca a chave.
 */
export function createAiProvider(
  config: ResolvedAiConfig,
  heuristic: AiProvider,
  log: (entry: Record<string, unknown>) => void,
  createClient: (config: ResolvedAiConfig) => ClaudeMessagesClient = createAnthropicClient,
): AiProvider {
  if (config.apiKey === null) {
    log({
      event: 'ai.provider_selected',
      provider: heuristic.name,
      reason: 'AI_API_KEY ausente',
    });
    return heuristic;
  }
  const claude = new ClaudeProvider(createClient(config), {
    model: config.model,
    maxTokens: config.maxTokens,
  });
  log({
    event: 'ai.provider_selected',
    provider: claude.name,
    fallback: heuristic.name,
    model: config.model,
    timeoutMs: config.timeoutMs,
  });
  return new FallbackAiProvider(claude, heuristic);
}
