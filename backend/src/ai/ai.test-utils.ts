import type { AiProvider, AiProviderName } from './ai.types';

type MockOf<F extends (...args: never[]) => unknown> = jest.Mock<
  ReturnType<F>,
  Parameters<F>
>;

/** Mock de AiProvider com propriedades (não métodos): evita unbound-method nos expects. */
export interface AiProviderMock {
  name: AiProviderName;
  classifyIdea: MockOf<AiProvider['classifyIdea']>;
  summarizeRankingInsights: MockOf<AiProvider['summarizeRankingInsights']>;
}

export function createAiProviderMock(
  name: AiProviderName = 'claude',
): AiProviderMock {
  return {
    name,
    classifyIdea: jest.fn(),
    summarizeRankingInsights: jest.fn(),
  };
}
