import type { IdeaAiFields } from '../services/ideasApi'

/** Ids das ideias ainda aguardando a classificação por IA, em ordem crescente. */
export function getPendingClassificationIds(ideas: (Pick<IdeaAiFields, 'aiStatus'> & { id: number })[]): number[] {
  return ideas
    .filter((idea) => idea.aiStatus === 'PENDING')
    .map((idea) => idea.id)
    .sort((a, b) => a - b)
}
