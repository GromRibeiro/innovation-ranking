import { request } from './api'

export type IdeaStatus = 'SUBMITTED' | 'APPROVED_FOR_EVALUATION' | 'IMPLEMENTED' | 'REJECTED'

/** Categoria atribuída pela IA (null enquanto PENDING ou se a classificação falhou). */
export type IdeaCategory = 'PROCESS' | 'PRODUCT' | 'COST' | 'SUSTAINABILITY' | 'OTHER'

/** Estado da classificação assíncrona por IA (ver docs/examples/ideas.md). */
export type IdeaAiStatus = 'PENDING' | 'COMPLETED' | 'FAILED'

/** Campos preenchidos pela classificação assíncrona. */
export interface IdeaAiFields {
  category: IdeaCategory | null
  /** Resumo de uma linha (≤ 280 caracteres). */
  summary: string | null
  aiStatus: IdeaAiStatus
  /** 'claude' ou 'heuristic'; null enquanto PENDING. */
  aiProvider: string | null
  aiProcessedAt: string | null
}

/** Item de `GET /ideas/mine` (points = soma dos eventos da ideia no ledger). */
export interface MyIdea extends IdeaAiFields {
  id: number
  title: string
  description: string
  status: IdeaStatus
  submittedAt: string
  approvedAt: string | null
  implementedAt: string | null
  rejectedAt: string | null
  points: number
  /**
   * Status para os quais este usuário pode mover a ideia agora (calculado no
   * servidor; vazio em status final ou com a simulação `IDEA_SELF_REVIEW` desligada).
   */
  allowedTransitions: IdeaStatus[]
}

export interface Idea extends IdeaAiFields {
  id: number
  authorId: number
  title: string
  description: string
  status: IdeaStatus
  submittedAt: string
  approvedAt: string | null
  implementedAt: string | null
  rejectedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface IdeaScoreEvent {
  id: number
  userId: number
  ideaId: number
  eventType: 'IDEA_SUBMITTED' | 'IDEA_APPROVED' | 'IDEA_IMPLEMENTED'
  points: number
  occurredAt: string
  createdAt: string
}

export interface CreateIdeaInput {
  title: string
  description: string
}

export interface IdeaMutationResponse {
  idea: Idea
  scoreEvent: IdeaScoreEvent | null
}

export function getMyIdeas(signal?: AbortSignal): Promise<MyIdea[]> {
  return request<MyIdea[]>('/ideas/mine', { signal })
}

/** O autor é sempre o usuário do token: o body não leva authorId. */
export function createIdea(input: CreateIdeaInput): Promise<IdeaMutationResponse> {
  return request<IdeaMutationResponse>('/ideas', {
    method: 'POST',
    body: { title: input.title.trim(), description: input.description.trim() },
  })
}

/** `justification` é obrigatória para ADMIN e opcional (ignorada) para o autor. */
export function changeIdeaStatus(
  ideaId: number,
  status: IdeaStatus,
  justification?: string,
): Promise<IdeaMutationResponse> {
  const trimmed = justification?.trim()
  return request<IdeaMutationResponse>(`/ideas/${ideaId}/status`, {
    method: 'PATCH',
    body: trimmed ? { status, justification: trimmed } : { status },
  })
}
