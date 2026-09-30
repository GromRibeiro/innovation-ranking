/**
 * E2E da indisponibilidade da IA. A aplicação sobe com a MESMA composição de
 * produção quando há AI_API_KEY (ClaudeProvider + FallbackAiProvider com o
 * heurístico, via createAiProvider), mas com um cliente FALSO do SDK: nenhuma
 * chamada de rede. Cada teste escolhe como o "Claude" se comporta.
 *
 * Contratos verificados:
 * - timeout / erro 5xx / recusa do Claude → heurístico; a criação da ideia
 *   continua 201 e os insights continuam 200 (nunca 500 por causa da IA);
 * - provider totalmente quebrado (nem o fallback responde) → ideia 201 com
 *   aiStatus FAILED e insights 200 pelo heurístico;
 * - nada de e-mail, nome ou id de usuário chega ao LLM.
 */
import Anthropic from '@anthropic-ai/sdk';
import request from 'supertest';
import { createAiProvider } from '../src/ai/ai-provider.factory';
import { resolveAiConfig } from '../src/ai/ai.config';
import { AI_CONFIG, AI_PROVIDER } from '../src/ai/ai.tokens';
import type { AiProvider, ResolvedAiConfig } from '../src/ai/ai.types';
import type { ClaudeMessagesClient } from '../src/ai/claude.provider';
import { HeuristicProvider } from '../src/ai/heuristic.provider';
import { SEED, bearer, createE2eApp, loginAs, type E2eContext } from './e2e-app';

type ClaudeBehavior = 'ok' | 'timeout' | 'server_error' | 'refusal';

interface MineItem {
  id: number;
  category: string | null;
  summary: string | null;
  aiStatus: 'PENDING' | 'COMPLETED' | 'FAILED';
  aiProvider: string | null;
}

interface InsightsBody {
  provider: string;
  insights: { headline: string; highlights: string[] };
  stats: { totals: { points: number } };
}

const POLL_TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 50;

function claudeMessage(
  text: string,
  stopReason: Anthropic.Message['stop_reason'] = 'end_turn',
): Anthropic.Message {
  return {
    id: 'msg_e2e',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [{ type: 'text', text, citations: null }],
    stop_reason: stopReason,
    stop_sequence: null,
  } as unknown as Anthropic.Message;
}

/** Cliente falso do SDK: registra os corpos enviados e responde conforme `behavior`. */
class FakeClaudeClient implements ClaudeMessagesClient {
  behavior: ClaudeBehavior = 'ok';
  readonly requests: Anthropic.MessageCreateParamsNonStreaming[] = [];

  readonly messages = {
    create: (
      body: Anthropic.MessageCreateParamsNonStreaming,
    ): Promise<Anthropic.Message> => {
      this.requests.push(body);
      const isInsights = JSON.stringify(body.messages).includes('<stats>');
      switch (this.behavior) {
        case 'timeout':
          return Promise.reject(new Anthropic.APIConnectionTimeoutError());
        case 'server_error':
          return Promise.reject(
            new Anthropic.InternalServerError(503, {}, 'overloaded', new Headers()),
          );
        case 'refusal':
          return Promise.resolve(claudeMessage('', 'refusal'));
        case 'ok':
          return Promise.resolve(
            claudeMessage(
              isInsights
                ? '{"headline":"Resumo do Claude","highlights":["Destaque 1","Destaque 2"]}'
                : '{"category":"PRODUCT","summary":"Resumo gerado pelo Claude."}',
            ),
          );
      }
    },
  };
}

/** Configuração com chave (ativa o Claude), sem reprocessar PENDING no boot e sem cache de insights. */
function fakeAiConfig(): ResolvedAiConfig {
  return resolveAiConfig(
    { apiKey: 'fake-key-e2e', reprocessLimit: '0', insightsCacheTtlMs: '0' },
    () => undefined,
  );
}

describe('IA indisponível (e2e, cliente falso do SDK)', () => {
  let ctx: E2eContext;
  let client: FakeClaudeClient;
  let userToken: string;
  let author: { id: number; name: string; email: string };

  async function createIdea(title: string, description: string): Promise<number> {
    const res = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(userToken))
      .send({ title, description })
      .expect(201);
    return (res.body as { idea: { id: number } }).idea.id;
  }

  async function waitForAi(ideaId: number): Promise<MineItem> {
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    for (;;) {
      const res = await request(ctx.server)
        .get('/api/ideas/mine')
        .set(bearer(userToken))
        .expect(200);
      const item = (res.body as MineItem[]).find((i) => i.id === ideaId);
      if (item && item.aiStatus !== 'PENDING') return item;
      if (Date.now() > deadline) {
        throw new Error(`Ideia ${ideaId} continuou PENDING após ${POLL_TIMEOUT_MS} ms`);
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }

  beforeAll(async () => {
    client = new FakeClaudeClient();
    ctx = await createE2eApp((builder) =>
      builder
        .overrideProvider(AI_CONFIG)
        .useFactory({ factory: fakeAiConfig })
        .overrideProvider(AI_PROVIDER)
        .useFactory({
          inject: [AI_CONFIG, HeuristicProvider],
          factory: (config: ResolvedAiConfig, heuristic: HeuristicProvider) =>
            createAiProvider(config, heuristic, () => undefined, () => client),
        }),
    );
    author = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'asc' },
      select: { id: true, name: true, email: true },
    });
    userToken = await loginAs(ctx.server, author.id);
  });

  beforeEach(() => {
    client.behavior = 'ok';
    client.requests.length = 0;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('deve classificar com o Claude quando o cliente do SDK responde normalmente', async () => {
    // Arrange / Act
    const ideaId = await createIdea(
      'Aplicativo de autoatendimento',
      'Clientes consultam pedidos sem ligar para a central.',
    );

    // Assert
    expect(await waitForAi(ideaId)).toMatchObject({
      aiStatus: 'COMPLETED',
      aiProvider: 'claude',
      category: 'PRODUCT',
      summary: 'Resumo gerado pelo Claude.',
    });
    expect(client.requests).toHaveLength(1);
  });

  it.each<[string, ClaudeBehavior]>([
    ['estoura o tempo (timeout)', 'timeout'],
    ['responde erro 5xx', 'server_error'],
    ['recusa a resposta (stop_reason refusal)', 'refusal'],
  ])(
    'deve responder 201 e classificar com o heurístico quando o Claude %s',
    async (_label, behavior) => {
      // Arrange
      client.behavior = behavior;

      // Act
      const res = await request(ctx.server)
        .post('/api/ideas')
        .set(bearer(userToken))
        .send({
          title: 'Reduzir despesas com estoque parado',
          description: 'Evitar compras duplicadas de material de escritório.',
        })
        .expect(201);

      // Assert
      const ideaId = (res.body as { idea: { id: number } }).idea.id;
      expect(res.body).toMatchObject({
        idea: { aiStatus: 'PENDING' },
        scoreEvent: { eventType: 'IDEA_SUBMITTED', points: 10 },
      });
      expect(await waitForAi(ideaId)).toMatchObject({
        aiStatus: 'COMPLETED',
        aiProvider: 'heuristic',
        category: 'COST',
        summary: 'Redução de custos: reduzir despesas com estoque parado.',
      });
      expect(client.requests).toHaveLength(1);
    },
  );

  it.each<[string, ClaudeBehavior]>([
    ['estoura o tempo (timeout)', 'timeout'],
    ['responde erro 5xx', 'server_error'],
    ['recusa a resposta (stop_reason refusal)', 'refusal'],
  ])(
    'deve responder 200 com insights do heurístico quando o Claude %s',
    async (_label, behavior) => {
      // Arrange
      client.behavior = behavior;

      // Act
      const res = await request(ctx.server)
        .get(`/api/ranking/insights?period=month&year=${SEED.tie.year}&month=${SEED.tie.month}`)
        .expect(200);

      // Assert
      const body = res.body as InsightsBody;
      expect(body.provider).toBe('heuristic');
      expect(body.insights.headline).toMatch(/^Agosto de 2026/);
      expect(body.insights.highlights.length).toBeGreaterThan(0);
      expect(body.stats.totals.points).toBeGreaterThan(0);
      expect(client.requests).toHaveLength(1);
    },
  );

  it('deve usar os insights do Claude quando o cliente do SDK responde normalmente', async () => {
    const res = await request(ctx.server)
      .get(`/api/ranking/insights?period=month&year=${SEED.tie.year}&month=${SEED.tie.month}`)
      .expect(200);

    expect(res.body).toMatchObject({
      provider: 'claude',
      insights: { headline: 'Resumo do Claude', highlights: ['Destaque 1', 'Destaque 2'] },
    });
  });

  it('não deve chamar o LLM quando o período dos insights não tem dados', async () => {
    const { year, month } = SEED.emptyMonth;

    const res = await request(ctx.server)
      .get(`/api/ranking/insights?period=month&year=${year}&month=${month}`)
      .expect(200);

    expect(res.body).toMatchObject({
      provider: 'heuristic',
      insights: { headline: 'Nenhuma atividade no período' },
    });
    expect(client.requests).toHaveLength(0);
  });

  it('não deve enviar e-mail, nome nem id do autor ao LLM quando classifica uma ideia com dados pessoais', async () => {
    // Arrange / Act
    const ideaId = await createIdea(
      'Canal de sugestões por e-mail',
      `Falar com ${author.email} ou pelo telefone (11) 98765-4321 para detalhes.`,
    );
    await waitForAi(ideaId);

    // Assert
    expect(client.requests).toHaveLength(1);
    const sent = JSON.stringify(client.requests[0]);
    expect(sent).toContain('Canal de sugestões por e-mail');
    expect(sent).not.toContain(author.email);
    expect(sent).not.toContain('98765-4321');
    expect(sent).not.toContain(author.name);
    expect(sent).not.toMatch(new RegExp(`"(authorId|userId)"\\s*:\\s*${author.id}\\b`));
  });

  it('não deve enviar nomes nem e-mails de usuários ao LLM quando gera os insights', async () => {
    // Arrange
    const users = await ctx.prisma.user.findMany({ select: { name: true, email: true } });

    // Act
    await request(ctx.server)
      .get('/api/ranking/insights?period=year&year=2026')
      .expect(200);

    // Assert
    expect(client.requests).toHaveLength(1);
    const sent = JSON.stringify(client.requests[0]);
    expect(sent).toContain('Participante A');
    const leaked = users.filter((u) => sent.includes(u.email) || sent.includes(u.name));
    expect(leaked).toEqual([]);
    expect(sent).not.toMatch(/"(userId|email|name)"/);
  });
});

describe('IA totalmente indisponível (e2e, provider que sempre falha)', () => {
  let ctx: E2eContext;
  let userToken: string;

  const brokenProvider: AiProvider = {
    name: 'claude',
    classifyIdea: () => Promise.reject(new Error('IA fora do ar')),
    summarizeRankingInsights: () => Promise.reject(new Error('IA fora do ar')),
  };

  beforeAll(async () => {
    ctx = await createE2eApp((builder) =>
      builder
        .overrideProvider(AI_CONFIG)
        .useFactory({ factory: fakeAiConfig })
        .overrideProvider(AI_PROVIDER)
        .useValue(brokenProvider),
    );
    const user = await ctx.prisma.user.findFirstOrThrow({
      where: { role: 'USER' },
      orderBy: { id: 'asc' },
    });
    userToken = await loginAs(ctx.server, user.id);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('deve responder 201, pontuar e marcar a classificação como FAILED quando nenhum provider responde', async () => {
    // Act
    const res = await request(ctx.server)
      .post('/api/ideas')
      .set(bearer(userToken))
      .send({
        title: 'Ideia com a IA fora do ar',
        description: 'A criação não pode depender da IA.',
      })
      .expect(201);

    // Assert
    const ideaId = (res.body as { idea: { id: number } }).idea.id;
    expect(res.body).toMatchObject({ scoreEvent: { eventType: 'IDEA_SUBMITTED', points: 10 } });
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    let idea = await ctx.prisma.idea.findUniqueOrThrow({ where: { id: ideaId } });
    while (idea.aiStatus === 'PENDING' && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      idea = await ctx.prisma.idea.findUniqueOrThrow({ where: { id: ideaId } });
    }
    expect(idea).toMatchObject({ aiStatus: 'FAILED', category: null, summary: null });
    expect(idea.aiProcessedAt).not.toBeNull();
  });

  it('deve responder 200 com insights do heurístico quando o provider lança erro', async () => {
    const res = await request(ctx.server)
      .get(`/api/ranking/insights?period=month&year=${SEED.tie.year}&month=${SEED.tie.month}`)
      .expect(200);

    expect(res.body).toMatchObject({ provider: 'heuristic' });
    expect((res.body as InsightsBody).insights.highlights.length).toBeGreaterThan(0);
  });
});
