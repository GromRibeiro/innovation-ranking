import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { MAX_SUMMARY_LENGTH, toSingleLine } from '../ai/ai-text';
import { AiProviderError, describeAiError } from '../ai/ai.errors';
import { AI_CONFIG, AI_PROVIDER } from '../ai/ai.tokens';
import {
  IDEA_CATEGORIES,
  type AiProvider,
  type AiProviderName,
  type ResolvedAiConfig,
} from '../ai/ai.types';
import { Clock } from '../common/clock/clock';
import { IdeasRepository } from './ideas.repository';

/** Classificações simultâneas no máximo (limita chamadas paralelas ao LLM). */
export const CLASSIFICATION_CONCURRENCY = 2;
/** Tamanho máximo da fila; excedente fica PENDING para o próximo boot. */
export const MAX_CLASSIFICATION_QUEUE = 1_000;

export type ClassificationOutcome = 'completed' | 'failed' | 'skipped';

/**
 * Classificação assíncrona de ideias (categoria + resumo), FORA do ciclo da
 * requisição e da transação de criação:
 * - fila em memória com concorrência limitada, iniciada via setImmediate;
 * - resultado gravado num único UPDATE (PENDING → COMPLETED | FAILED);
 * - nenhuma falha de IA/banco propaga (sem unhandled rejection);
 * - no boot, reprocessa ideias PENDING (inclui as que ficaram na fila de uma
 *   instância encerrada).
 * Limitação: a fila não é durável nem compartilhada entre instâncias; o
 * reprocessamento no boot cobre a perda de itens em memória.
 */
@Injectable()
export class IdeaClassificationService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(IdeaClassificationService.name);
  private readonly queue: number[] = [];
  private readonly queued = new Set<number>();
  private active = 0;
  private stopped = false;
  private idleWaiters: (() => void)[] = [];

  constructor(
    private readonly ideas: IdeasRepository,
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    @Inject(AI_CONFIG) private readonly config: ResolvedAiConfig,
    private readonly clock: Clock,
  ) {}

  /**
   * Agenda a classificação e retorna imediatamente. false quando a ideia já
   * está na fila, a fila está cheia ou a aplicação está encerrando.
   */
  enqueue(ideaId: number): boolean {
    if (this.stopped || this.queued.has(ideaId)) return false;
    if (this.queued.size >= MAX_CLASSIFICATION_QUEUE) {
      this.logger.warn({
        event: 'idea.ai_queue_full',
        ideaId,
        queued: this.queued.size,
      });
      return false;
    }
    this.queued.add(ideaId);
    this.queue.push(ideaId);
    setImmediate(() => this.pump());
    return true;
  }

  /** Enfileira até `reprocessLimit` ideias PENDING. Nunca lança. */
  async reprocessPending(): Promise<number> {
    const limit = this.config.reprocessLimit;
    if (limit <= 0) return 0;
    try {
      const ids = await this.ideas.findPendingClassificationIds(limit);
      const enqueued = ids.filter((id) => this.enqueue(id)).length;
      if (ids.length > 0) {
        this.logger.log({
          event: 'idea.ai_reprocess_scheduled',
          pending: ids.length,
          enqueued,
          limit,
        });
      }
      return enqueued;
    } catch (error) {
      this.logger.error({
        event: 'idea.ai_reprocess_failed',
        ...describeAiError(error),
      });
      return 0;
    }
  }

  onApplicationBootstrap(): void {
    void this.reprocessPending();
  }

  /** Para de aceitar itens e aguarda os que estão em andamento. */
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    for (const id of this.queue.splice(0)) this.queued.delete(id);
    await this.whenIdle();
  }

  /** Resolve quando não há itens na fila nem em andamento. */
  whenIdle(): Promise<void> {
    if (this.isIdle()) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  /**
   * Classifica uma ideia e grava o resultado. Nunca lança: falhas viram
   * FAILED (ou apenas log, se nem isso for possível).
   */
  async classify(ideaId: number): Promise<ClassificationOutcome> {
    const startedAt = this.clock.now().getTime();
    let providerName: AiProviderName | null = null;
    try {
      const idea = await this.ideas.findClassificationSource(ideaId);
      if (!idea) {
        this.logger.warn({
          event: 'idea.ai_skipped',
          ideaId,
          reason: 'not_found',
        });
        return 'skipped';
      }

      providerName = this.provider.name;
      const result = await this.provider.classifyIdea({
        title: idea.title,
        description: idea.description,
      });
      providerName = result.provider;
      const summary = toSingleLine(result.summary, MAX_SUMMARY_LENGTH);
      if (!IDEA_CATEGORIES.includes(result.category) || summary === '') {
        throw new AiProviderError(result.provider, 'invalid_output');
      }

      const saved = await this.ideas.saveClassification(ideaId, {
        category: result.category,
        summary,
        provider: result.provider,
        processedAt: this.clock.now(),
      });
      if (!saved) {
        this.logger.warn({
          event: 'idea.ai_skipped',
          ideaId,
          reason: 'not_pending',
        });
        return 'skipped';
      }
      this.logger.log({
        event: 'idea.ai_classified',
        ideaId,
        provider: result.provider,
        category: result.category,
        durationMs: this.clock.now().getTime() - startedAt,
      });
      return 'completed';
    } catch (error) {
      if (error instanceof AiProviderError) providerName = error.provider;
      this.logger.warn({
        event: 'idea.ai_failed',
        ideaId,
        provider: providerName,
        ...describeAiError(error),
      });
      return this.markFailed(ideaId, providerName);
    }
  }

  private async markFailed(
    ideaId: number,
    provider: AiProviderName | null,
  ): Promise<ClassificationOutcome> {
    try {
      await this.ideas.markClassificationFailed(ideaId, {
        provider,
        processedAt: this.clock.now(),
      });
    } catch (error) {
      this.logger.error({
        event: 'idea.ai_failed_not_saved',
        ideaId,
        ...describeAiError(error),
      });
    }
    return 'failed';
  }

  private pump(): void {
    while (this.active < CLASSIFICATION_CONCURRENCY && this.queue.length > 0) {
      const ideaId = this.queue.shift() as number;
      this.active += 1;
      void this.classify(ideaId).finally(() => {
        this.active -= 1;
        this.queued.delete(ideaId);
        this.pump();
        this.notifyIdle();
      });
    }
    this.notifyIdle();
  }

  private isIdle(): boolean {
    return this.active === 0 && this.queue.length === 0;
  }

  private notifyIdle(): void {
    if (!this.isIdle()) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const resolve of waiters) resolve();
  }
}
