import type { AiProviderName, IdeaCategory } from '../ai/ai.types';
import type { ScoreEventRecord } from '../events/events.types';
import type {
  IdeaLifecycleState,
  IdeaStatus,
  StatusChangePlan,
} from '../scoring/scoring.types';

/** Estado da classificação por IA (espelha o enum IdeaAiStatus). */
export type IdeaAiStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

/**
 * Campos da classificação por IA (CHECK ideas_ai_state_chk):
 * PENDING → todos nulos; COMPLETED → todos preenchidos;
 * FAILED → category/summary nulos, aiProcessedAt preenchido.
 */
export interface IdeaAiFields {
  category: IdeaCategory | null;
  summary: string | null;
  aiStatus: IdeaAiStatus;
  /** 'claude' | 'heuristic' (string: valores antigos/futuros do banco). */
  aiProvider: string | null;
  aiProcessedAt: Date | null;
}

export interface IdeaRecord extends IdeaLifecycleState, IdeaAiFields {
  id: number;
  authorId: number;
  title: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewIdea {
  authorId: number;
  title: string;
  description: string;
  submittedAt: Date;
}

export interface IdeaStatusUpdate {
  status: IdeaStatus;
  dates: StatusChangePlan['dates'];
}

/** Resposta dos casos de uso: a ideia e o evento de pontuação gerado (se houver). */
export interface IdeaWithScoreEvent {
  idea: IdeaRecord;
  scoreEvent: ScoreEventRecord | null;
}

/**
 * Ideia do usuário autenticado como lida do banco. `points` = soma dos
 * eventos da ideia no ledger (automáticos + estornos ligados à ideia).
 */
export interface MyIdeaRow extends IdeaAiFields {
  id: number;
  title: string;
  description: string;
  status: IdeaStatus;
  submittedAt: Date;
  approvedAt: Date | null;
  implementedAt: Date | null;
  rejectedAt: Date | null;
  points: number;
}

/**
 * Ideia do usuário autenticado (`GET /ideas/mine`). `allowedTransitions` é
 * calculado no servidor: status para os quais ESTE usuário pode mover a ideia
 * agora (vazio quando a auto-avaliação está desligada, o status é final ou o
 * usuário é ADMIN — admin avança pelo PATCH com justificativa).
 */
export interface MyIdea extends MyIdeaRow {
  allowedTransitions: IdeaStatus[];
}

/** O que a classificação lê da ideia: nunca dados do autor. */
export interface IdeaClassificationSource {
  id: number;
  title: string;
  description: string;
}

export interface CompletedClassification {
  category: IdeaCategory;
  summary: string;
  provider: AiProviderName;
  processedAt: Date;
}

export interface FailedClassification {
  /** Último provider tentado, se conhecido. */
  provider: AiProviderName | null;
  processedAt: Date;
}
