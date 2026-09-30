import { Logger } from '@nestjs/common';
import { resolveAiConfig } from '../ai/ai.config';
import { AiProviderError } from '../ai/ai.errors';
import {
  createAiProviderMock,
  type AiProviderMock,
} from '../ai/ai.test-utils';
import type { AiProvider, IdeaCategory } from '../ai/ai.types';
import { HeuristicProvider } from '../ai/heuristic.provider';
import type { Clock } from '../common/clock/clock';
import {
  CLASSIFICATION_CONCURRENCY,
  IdeaClassificationService,
  MAX_CLASSIFICATION_QUEUE,
} from './idea-classification.service';
import type { IdeasRepository } from './ideas.repository';

const T0 = new Date('2026-09-29T12:00:00.000Z');
const SOURCE = {
  id: 42,
  title: 'Reduzir despesas com estoque',
  description: 'Evitar compras duplicadas.',
};

type RepoMock = jest.Mocked<
  Pick<
    IdeasRepository,
    | 'findClassificationSource'
    | 'findPendingClassificationIds'
    | 'saveClassification'
    | 'markClassificationFailed'
  >
>;

describe('IdeaClassificationService', () => {
  let repo: RepoMock;
  let provider: AiProviderMock;
  let nowMs: number;
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  function build(
    overrides: { reprocessLimit?: string; ai?: AiProvider } = {},
  ): IdeaClassificationService {
    const clock: Clock = { now: () => new Date(nowMs) };
    return new IdeaClassificationService(
      repo as unknown as IdeasRepository,
      overrides.ai ?? provider,
      resolveAiConfig({ reprocessLimit: overrides.reprocessLimit }, jest.fn()),
      clock,
    );
  }

  beforeEach(() => {
    nowMs = T0.getTime();
    repo = {
      findClassificationSource: jest.fn().mockResolvedValue(SOURCE),
      findPendingClassificationIds: jest.fn().mockResolvedValue([]),
      saveClassification: jest.fn().mockResolvedValue(true),
      markClassificationFailed: jest.fn().mockResolvedValue(true),
    };
    provider = createAiProviderMock('claude');
    provider.classifyIdea.mockImplementation(() => {
      nowMs += 250;
      return Promise.resolve({
        category: 'COST' as IdeaCategory,
        summary: 'Redução de custos: estoque.',
        provider: 'claude' as const,
      });
    });
    logSpy = jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    warnSpy = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    errorSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('classify', () => {
    it('deve gravar COMPLETED com categoria, resumo, provider e data quando o provider responde', async () => {
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('completed');
      expect(repo.saveClassification).toHaveBeenCalledWith(42, {
        category: 'COST',
        summary: 'Redução de custos: estoque.',
        provider: 'claude',
        processedAt: new Date(T0.getTime() + 250),
      });
      expect(repo.markClassificationFailed).not.toHaveBeenCalled();
    });

    it('deve enviar ao provider somente título e descrição quando classifica', async () => {
      const service = build();

      await service.classify(42);

      expect(provider.classifyIdea).toHaveBeenCalledWith({
        title: SOURCE.title,
        description: SOURCE.description,
      });
    });

    it('deve logar idea.ai_classified com id, provider, categoria e duração quando conclui', async () => {
      const service = build();

      await service.classify(42);

      expect(logSpy).toHaveBeenCalledWith({
        event: 'idea.ai_classified',
        ideaId: 42,
        provider: 'claude',
        category: 'COST',
        durationMs: 250,
      });
      expect(JSON.stringify(logSpy.mock.calls)).not.toContain(SOURCE.title);
    });

    it('deve gravar provider heuristic quando o composto caiu no fallback', async () => {
      const service = build({ ai: new HeuristicProvider() });

      await service.classify(42);

      expect(repo.saveClassification).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ provider: 'heuristic', category: 'COST' }),
      );
    });

    it('deve normalizar o resumo para uma linha quando o provider devolve quebras', async () => {
      provider.classifyIdea.mockResolvedValue({
        category: 'OTHER',
        summary: ' Linha 1\r\nLinha 2 ',
        provider: 'claude',
      });
      const service = build();

      await service.classify(42);

      expect(repo.saveClassification).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ summary: 'Linha 1 Linha 2' }),
      );
    });

    it('deve gravar FAILED com o provider tentado quando o provider lança AiProviderError', async () => {
      provider.classifyIdea.mockRejectedValue(
        new AiProviderError('heuristic', 'unknown'),
      );
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('failed');
      expect(repo.markClassificationFailed).toHaveBeenCalledWith(42, {
        provider: 'heuristic',
        processedAt: T0,
      });
      expect(repo.saveClassification).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'idea.ai_failed',
          ideaId: 42,
          provider: 'heuristic',
          errorType: 'AiProviderError',
        }),
      );
    });

    it('deve gravar FAILED com o nome do provider ativo quando ele lança erro genérico', async () => {
      provider.classifyIdea.mockRejectedValue(new TypeError('boom'));
      const service = build();

      await service.classify(42);

      expect(repo.markClassificationFailed).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ provider: 'claude' }),
      );
    });

    it('deve gravar FAILED quando a categoria devolvida está fora do enum', async () => {
      provider.classifyIdea.mockResolvedValue({
        category: 'MARKETING' as IdeaCategory,
        summary: 'x',
        provider: 'claude',
      });
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('failed');
      expect(repo.saveClassification).not.toHaveBeenCalled();
    });

    it('deve gravar FAILED sem provider quando a leitura da ideia falha', async () => {
      repo.findClassificationSource.mockRejectedValue(new Error('db down'));
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('failed');
      expect(provider.classifyIdea).not.toHaveBeenCalled();
      expect(repo.markClassificationFailed).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ provider: null }),
      );
    });

    it('deve apenas logar e não lançar quando nem o FAILED consegue ser gravado', async () => {
      provider.classifyIdea.mockRejectedValue(new Error('down'));
      repo.markClassificationFailed.mockRejectedValue(new Error('db down'));
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('failed');
      expect(errorSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'idea.ai_failed_not_saved',
          ideaId: 42,
        }),
      );
    });

    it('deve ignorar quando a ideia não existe mais', async () => {
      repo.findClassificationSource.mockResolvedValue(null);
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('skipped');
      expect(provider.classifyIdea).not.toHaveBeenCalled();
      expect(repo.markClassificationFailed).not.toHaveBeenCalled();
    });

    it('deve ignorar quando a ideia já não está PENDING ao gravar', async () => {
      repo.saveClassification.mockResolvedValue(false);
      const service = build();

      const outcome = await service.classify(42);

      expect(outcome).toBe('skipped');
      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'idea.ai_skipped', reason: 'not_pending' }),
      );
    });
  });

  describe('fila', () => {
    it('deve classificar em segundo plano quando uma ideia é enfileirada', async () => {
      const service = build();

      const accepted = service.enqueue(42);
      expect(provider.classifyIdea).not.toHaveBeenCalled();
      await service.whenIdle();

      expect(accepted).toBe(true);
      expect(repo.saveClassification).toHaveBeenCalledTimes(1);
    });

    it('deve não gerar rejeição não tratada quando o provider falha na fila', async () => {
      const unhandled = jest.fn();
      process.on('unhandledRejection', unhandled);
      provider.classifyIdea.mockRejectedValue(new Error('down'));
      repo.markClassificationFailed.mockRejectedValue(new Error('db down'));
      const service = build();

      service.enqueue(42);
      await service.whenIdle();
      await new Promise((resolve) => setImmediate(resolve));
      process.off('unhandledRejection', unhandled);

      expect(unhandled).not.toHaveBeenCalled();
    });

    it('deve ignorar a ideia repetida quando ela já está na fila', async () => {
      const service = build();

      const first = service.enqueue(42);
      const second = service.enqueue(42);
      await service.whenIdle();

      expect([first, second]).toEqual([true, false]);
      expect(provider.classifyIdea).toHaveBeenCalledTimes(1);
    });

    it('deve limitar as classificações simultâneas quando há várias ideias na fila', async () => {
      let active = 0;
      let maxActive = 0;
      provider.classifyIdea.mockImplementation(async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setImmediate(resolve));
        active -= 1;
        return { category: 'OTHER', summary: 'x', provider: 'claude' };
      });
      const service = build();

      for (let id = 1; id <= 6; id += 1) service.enqueue(id);
      await service.whenIdle();

      expect(maxActive).toBe(CLASSIFICATION_CONCURRENCY);
      expect(repo.saveClassification).toHaveBeenCalledTimes(6);
    });

    it('deve recusar novos itens quando a fila está cheia', () => {
      const service = build();
      for (let id = 1; id <= MAX_CLASSIFICATION_QUEUE; id += 1) {
        service.enqueue(id);
      }

      const accepted = service.enqueue(MAX_CLASSIFICATION_QUEUE + 1);

      expect(accepted).toBe(false);
      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'idea.ai_queue_full' }),
      );
      return service.onModuleDestroy();
    });

    it('deve descartar pendentes, aguardar os em andamento e recusar novos itens quando o módulo é destruído', async () => {
      const releases: (() => void)[] = [];
      provider.classifyIdea.mockImplementation(
        () =>
          new Promise((resolve) => {
            releases.push(() =>
              resolve({ category: 'OTHER', summary: 'x', provider: 'claude' }),
            );
          }),
      );
      const service = build();
      for (let id = 1; id <= CLASSIFICATION_CONCURRENCY + 2; id += 1) {
        service.enqueue(id);
      }
      await new Promise((resolve) => setImmediate(resolve));

      const destroyed = service.onModuleDestroy();
      for (const release of releases) release();
      await destroyed;

      expect(repo.saveClassification).toHaveBeenCalledTimes(
        CLASSIFICATION_CONCURRENCY,
      );
      expect(service.enqueue(99)).toBe(false);
    });

    it('deve resolver imediatamente quando não há trabalho', async () => {
      const service = build();

      await expect(service.whenIdle()).resolves.toBeUndefined();
    });
  });

  describe('reprocessamento no boot', () => {
    it('deve enfileirar as ideias PENDING respeitando o limite quando a aplicação sobe', async () => {
      repo.findPendingClassificationIds.mockResolvedValue([148, 149, 150]);
      const service = build({ reprocessLimit: '20' });

      service.onApplicationBootstrap();
      await new Promise((resolve) => setImmediate(resolve));
      await service.whenIdle();

      expect(repo.findPendingClassificationIds).toHaveBeenCalledWith(20);
      expect(repo.saveClassification.mock.calls.map(([id]) => id)).toEqual([
        148, 149, 150,
      ]);
      expect(logSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'idea.ai_reprocess_scheduled',
          pending: 3,
          enqueued: 3,
        }),
      );
    });

    it('deve devolver quantas foram enfileiradas quando reprocessa', async () => {
      repo.findPendingClassificationIds.mockResolvedValue([1, 2]);
      const service = build();

      const enqueued = await service.reprocessPending();
      await service.whenIdle();

      expect(enqueued).toBe(2);
    });

    it('deve não consultar o banco quando o limite de reprocessamento é zero', async () => {
      const service = build({ reprocessLimit: '0' });

      const enqueued = await service.reprocessPending();

      expect(enqueued).toBe(0);
      expect(repo.findPendingClassificationIds).not.toHaveBeenCalled();
    });

    it('deve apenas logar quando a busca de PENDING falha', async () => {
      repo.findPendingClassificationIds.mockRejectedValue(new Error('db down'));
      const service = build();

      const enqueued = await service.reprocessPending();

      expect(enqueued).toBe(0);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.objectContaining({ event: 'idea.ai_reprocess_failed' }),
      );
    });

    it('deve não logar agendamento quando não há ideias PENDING', async () => {
      const service = build();

      await service.reprocessPending();

      expect(logSpy).not.toHaveBeenCalled();
    });
  });
});
