import Anthropic from '@anthropic-ai/sdk';
import { createAiProvider, createAnthropicClient } from './ai-provider.factory';
import { resolveAiConfig } from './ai.config';
import { FallbackAiProvider } from './fallback.provider';
import { HeuristicProvider } from './heuristic.provider';

describe('ai-provider.factory', () => {
  const heuristic = new HeuristicProvider();

  it('deve usar somente o heurístico sem criar cliente quando não há AI_API_KEY', () => {
    const log = jest.fn();
    const createClient = jest.fn();

    const provider = createAiProvider(
      resolveAiConfig({ apiKey: '' }, jest.fn()),
      heuristic,
      log,
      createClient,
    );

    expect(provider).toBe(heuristic);
    expect(createClient).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'ai.provider_selected',
        provider: 'heuristic',
      }),
    );
  });

  it('deve compor Claude com fallback heurístico quando há AI_API_KEY', () => {
    const log = jest.fn();
    const createClient = jest.fn().mockReturnValue({
      messages: { create: jest.fn() },
    });
    const config = resolveAiConfig({ apiKey: 'sk-test-secret' }, jest.fn());

    const provider = createAiProvider(config, heuristic, log, createClient);

    expect(provider).toBeInstanceOf(FallbackAiProvider);
    expect(provider.name).toBe('claude');
    expect(createClient).toHaveBeenCalledWith(config);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'claude',
        fallback: 'heuristic',
        model: 'claude-opus-5-5',
        timeoutMs: 10_000,
      }),
    );
  });

  it('deve não registrar a chave no log de boot quando há AI_API_KEY', () => {
    const log = jest.fn();

    createAiProvider(
      resolveAiConfig({ apiKey: 'sk-test-secret' }, jest.fn()),
      heuristic,
      log,
      () => ({ messages: { create: jest.fn() } }),
    );

    expect(JSON.stringify(log.mock.calls)).not.toContain('sk-test-secret');
  });

  it('deve configurar timeout em ms e poucas novas tentativas quando cria o cliente do SDK', () => {
    const config = resolveAiConfig(
      { apiKey: 'sk-test', timeoutMs: '7000' },
      jest.fn(),
    );

    const client = createAnthropicClient(config);

    expect(client).toBeInstanceOf(Anthropic);
    expect((client as Anthropic).timeout).toBe(7000);
    expect((client as Anthropic).maxRetries).toBe(1);
  });

  it('deve criar o cliente oficial do SDK por padrão quando não recebe fábrica', () => {
    const provider = createAiProvider(
      resolveAiConfig({ apiKey: 'sk-test' }, jest.fn()),
      heuristic,
      jest.fn(),
    );

    expect(provider).toBeInstanceOf(FallbackAiProvider);
  });
});
