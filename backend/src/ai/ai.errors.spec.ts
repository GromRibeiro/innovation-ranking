import { AiProviderError, describeAiError } from './ai.errors';

describe('ai.errors', () => {
  it('deve descrever motivo e status quando o erro é AiProviderError com HTTP', () => {
    const error = new AiProviderError('claude', 'rate_limited', 429);

    expect(describeAiError(error)).toEqual({
      errorType: 'AiProviderError',
      reason: 'rate_limited',
      status: 429,
    });
    expect(error.message).toContain('HTTP 429');
  });

  it('deve omitir o status quando o AiProviderError não tem HTTP', () => {
    const error = new AiProviderError('claude', 'refusal');

    expect(describeAiError(error)).toEqual({
      errorType: 'AiProviderError',
      reason: 'refusal',
    });
  });

  it('deve usar apenas o nome da classe quando o erro é genérico', () => {
    const described = describeAiError(new TypeError('conteúdo sensível'));

    expect(described).toEqual({ errorType: 'TypeError' });
  });

  it('deve usar o tipo do valor quando o lançado não é um Error', () => {
    expect(describeAiError('falhou')).toEqual({ errorType: 'string' });
  });
});
