import {
  AI_MAX_RETRIES,
  DEFAULT_AI_MODEL,
  DEFAULT_AI_REPROCESS_LIMIT,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_INSIGHTS_CACHE_TTL_MS,
  resolveAiConfig,
} from './ai.config';

describe('resolveAiConfig', () => {
  it('deve usar somente o heurístico e os padrões quando nenhuma variável está definida', () => {
    const warn = jest.fn();

    const config = resolveAiConfig({}, warn);

    expect(config).toEqual({
      apiKey: null,
      model: DEFAULT_AI_MODEL,
      timeoutMs: DEFAULT_AI_TIMEOUT_MS,
      maxRetries: AI_MAX_RETRIES,
      maxTokens: 2048,
      reprocessLimit: DEFAULT_AI_REPROCESS_LIMIT,
      insightsCacheTtlMs: DEFAULT_INSIGHTS_CACHE_TTL_MS,
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('deve usar o modelo claude-opus-5-5 quando AI_MODEL não é informado', () => {
    expect(DEFAULT_AI_MODEL).toBe('claude-opus-5-5');
  });

  it('deve tratar a chave como ausente quando AI_API_KEY só tem espaços', () => {
    const config = resolveAiConfig({ apiKey: '   ' }, jest.fn());

    expect(config.apiKey).toBeNull();
  });

  it('deve aplicar chave, modelo e limites quando as variáveis são válidas', () => {
    const config = resolveAiConfig(
      {
        apiKey: ' sk-test ',
        model: 'claude-sonnet-5-5',
        timeoutMs: '5000',
        reprocessLimit: '0',
        insightsCacheTtlMs: '60000',
      },
      jest.fn(),
    );

    expect(config).toMatchObject({
      apiKey: 'sk-test',
      model: 'claude-sonnet-5-5',
      timeoutMs: 5000,
      reprocessLimit: 0,
      insightsCacheTtlMs: 60000,
    });
  });

  it.each([['abc'], ['500'], ['999999'], ['-1'], ['1.5']])(
    'deve avisar e usar o timeout padrão quando AI_TIMEOUT_MS é %s',
    (timeoutMs) => {
      const warn = jest.fn();

      const config = resolveAiConfig({ timeoutMs }, warn);

      expect(config.timeoutMs).toBe(DEFAULT_AI_TIMEOUT_MS);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('AI_TIMEOUT_MS inválida'),
      );
    },
  );

  it('deve não incluir a chave na mensagem de aviso quando outra variável é inválida', () => {
    const warn = jest.fn();

    resolveAiConfig({ apiKey: 'sk-secret-123', reprocessLimit: 'x' }, warn);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('sk-secret-123');
  });
});
