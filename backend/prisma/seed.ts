/**
 * Seed determinístico do innovation-ranking.
 *
 * - PRNG com seed fixa (SEED_RANDOM_SEED, padrão 42) e data de referência fixa
 *   (SEED_REFERENCE_DATE, padrão 2026-09-28T12:00:00Z). Nada de Math.random()
 *   ou new Date() sem argumento: duas execuções num banco limpo produzem os
 *   mesmos dados (inclusive ids, pois as sequences são reiniciadas).
 * - Janela: 12 meses corridos terminando no mês da data de referência.
 * - 30 colaboradores em 5 departamentos + 1 admin; ~150 ideias; eventos
 *   coerentes com o status de cada ideia; ajustes e estornos com auditoria.
 * - Cenários fixos para testes:
 *   * mês sem eventos: o 3º mês da janela (dez/2025 com a data padrão),
 *     "recesso coletivo" — nenhuma data cai nele;
 *   * empate no 1º lugar do mês anterior ao de referência (ago/2026 com a data
 *     padrão), fechado por um ajuste manual auditado;
 *   * estornos já registrados (inclusive de um ajuste manual);
 *   * 2 colaboradores recém-contratados sem nenhuma pontuação.
 * - Classificação por IA SEM IA: a categoria vem do tema (template) da ideia e
 *   o resumo é uma frase curta derivada do título, com ai_provider='heuristic'.
 *   As 3 ideias mais recentes ficam PENDING e a 4ª mais recente FAILED (estados
 *   de UI/testes). Títulos e descrições não contêm nomes nem e-mails: são o
 *   único conteúdo enviado ao LLM em runtime.
 * - Nenhum sorteio novo foi adicionado para a classificação: a sequência do
 *   PRNG (e, portanto, usuários, ideias, eventos e ranking) não muda.
 * - user_monthly_scores é preenchido SOMENTE via recordScoreEventInTransaction
 *   (evento + upsert incremental na mesma transação). Nenhum total é inserido
 *   diretamente.
 */
import {
  IdeaAiStatus,
  IdeaCategory,
  IdeaStatus,
  ScoreEventType,
  UserRole,
  type PrismaClient,
} from '../src/generated/prisma/client';
import { resetDatabase, DEFAULT_SCORING_WEIGHTS } from './factories';
import { createPrismaClient } from './lib/prisma-client';
import { SeededRandom } from './lib/random';
import {
  monthKeyUtc,
  recordScoreEventInTransaction,
  scoreAuditEntry,
  type AutomaticEventType,
} from './lib/record-score-event';

const DAY_MS = 24 * 60 * 60 * 1000;

const REFERENCE_DATE = new Date(
  process.env['SEED_REFERENCE_DATE'] ?? '2026-09-28T12:00:00.000Z',
);
const RANDOM_SEED = Number(process.env['SEED_RANDOM_SEED'] ?? 42);

const USERS_PER_DEPARTMENT = 6;
const IDEA_COUNT = 150;
const NEW_HIRES = 2; // últimos usuários: sem ideias/pontos

const DEPARTMENTS = [
  'Engenharia',
  'Produto',
  'Operações',
  'Comercial',
  'Recursos Humanos',
] as const;

const FIRST_NAMES = [
  'Ana', 'Bruno', 'Camila', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique',
  'Isabela', 'João', 'Larissa', 'Lucas', 'Mariana', 'Mateus', 'Natália', 'Otávio',
  'Paula', 'Rafael', 'Renata', 'Rodrigo', 'Sabrina', 'Thiago', 'Vanessa', 'Vinícius',
  'Beatriz', 'Carlos', 'Débora', 'Fernando', 'Helena', 'Igor', 'Juliana', 'Marcelo',
];
const LAST_NAMES = [
  'Almeida', 'Barbosa', 'Cardoso', 'Costa', 'Dias', 'Fernandes', 'Gomes', 'Lima',
  'Martins', 'Melo', 'Moreira', 'Nascimento', 'Oliveira', 'Pereira', 'Ribeiro',
  'Rocha', 'Santos', 'Silva', 'Souza', 'Teixeira', 'Vieira', 'Azevedo', 'Castro',
];

const IDEA_ACTIONS = [
  'Automatizar', 'Digitalizar', 'Simplificar', 'Padronizar', 'Integrar',
  'Reduzir o tempo de', 'Criar indicadores para', 'Reformular',
];
/**
 * Temas das ideias com a categoria "verdadeira" do template (usada como
 * classificação heurística no seed). Mantenha 12 itens: o tamanho da lista
 * entra no sorteio e alterá-lo mudaria todos os dados gerados.
 */
const IDEA_SUBJECTS: readonly { text: string; category: IdeaCategory }[] = [
  { text: 'o onboarding de novos colaboradores', category: IdeaCategory.PROCESS },
  { text: 'a aprovação de despesas', category: IdeaCategory.COST },
  { text: 'o controle de estoque', category: IdeaCategory.COST },
  { text: 'o atendimento ao cliente', category: IdeaCategory.PRODUCT },
  { text: 'a gestão de contratos', category: IdeaCategory.PROCESS },
  { text: 'o consumo de energia dos escritórios', category: IdeaCategory.SUSTAINABILITY },
  { text: 'a triagem de chamados de TI', category: IdeaCategory.PROCESS },
  { text: 'a coleta de feedback dos clientes', category: IdeaCategory.PRODUCT },
  { text: 'o descarte de equipamentos eletrônicos', category: IdeaCategory.SUSTAINABILITY },
  { text: 'o planejamento de férias', category: IdeaCategory.OTHER },
  { text: 'a emissão de propostas comerciais', category: IdeaCategory.PRODUCT },
  { text: 'a comunicação interna', category: IdeaCategory.OTHER },
];

/** Prefixo do resumo heurístico por categoria. */
const SUMMARY_PREFIX: Record<IdeaCategory, string> = {
  PROCESS: 'Melhoria de processo',
  PRODUCT: 'Melhoria de produto ou serviço',
  COST: 'Redução de custos',
  SUSTAINABILITY: 'Iniciativa de sustentabilidade',
  OTHER: 'Iniciativa interna',
};

/** Ideias mais recentes deixadas sem classificação (estados de UI/testes). */
const AI_PENDING_RECENT = 3;
const AI_FAILED_RECENT = 1;
const AI_PROVIDER_SEED = 'heuristic';
const IDEA_MEANS = [
  'com chatbot interno', 'via RPA', 'com painel em tempo real',
  'usando formulários digitais', 'com integração ao ERP',
  'com checklist compartilhado', 'com alertas automáticos',
];

const ADJUSTMENT_REASONS_POSITIVE = [
  'Mentoria de novos autores de ideias no programa de inovação',
  'Participação como jurado no hackathon interno',
  'Apresentação de case de inovação no evento trimestral',
  'Contribuição relevante na melhoria de ideia de outro colaborador',
];
const ADJUSTMENT_REASONS_NEGATIVE = [
  'Correção: pontos de ideia registrada em duplicidade por outro canal',
  'Correção: ideia enviada fora do regulamento do programa',
];

// ---------------------------------------------------------------------------
// Datas (UTC)
// ---------------------------------------------------------------------------

function monthStartUtc(year: number, monthIndex0: number): Date {
  return new Date(Date.UTC(year, monthIndex0, 1));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

const WINDOW_START = monthStartUtc(
  REFERENCE_DATE.getUTCFullYear(),
  REFERENCE_DATE.getUTCMonth() - 11,
);
const EMPTY_MONTH_START = monthStartUtc(
  WINDOW_START.getUTCFullYear(),
  WINDOW_START.getUTCMonth() + 2,
);
const EMPTY_MONTH_END = monthStartUtc(
  EMPTY_MONTH_START.getUTCFullYear(),
  EMPTY_MONTH_START.getUTCMonth() + 1,
);
const TIE_MONTH_START = monthStartUtc(
  REFERENCE_DATE.getUTCFullYear(),
  REFERENCE_DATE.getUTCMonth() - 1,
);
const TIE_MONTH = monthKeyUtc(TIE_MONTH_START);

/** Empurra datas do mês sem eventos para o mês seguinte (mesma distância). */
function avoidEmptyMonth(date: Date): Date {
  if (date >= EMPTY_MONTH_START && date < EMPTY_MONTH_END) {
    return new Date(
      EMPTY_MONTH_END.getTime() + (date.getTime() - EMPTY_MONTH_START.getTime()),
    );
  }
  return date;
}

/** Horário comercial pseudoaleatório (09:00–17:59 UTC) no dia da data. */
function atBusinessHour(rng: SeededRandom, date: Date): Date {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  return new Date(
    d.getTime() + rng.int(9, 17) * 3_600_000 + rng.int(0, 59) * 60_000,
  );
}

function isSameUtcMonth(date: Date, key: { year: number; month: number }) {
  const k = monthKeyUtc(date);
  return k.year === key.year && k.month === key.month;
}

// ---------------------------------------------------------------------------
// Plano em memória
// ---------------------------------------------------------------------------

interface PlannedUser {
  key: number; // índice 0-based, vira id = key + 1 após RESTART IDENTITY
  name: string;
  email: string;
  department: string;
  role: UserRole;
  createdAt: Date;
  activity: number; // peso de atividade (distribuição desigual)
  quality: number; // chance relativa de a ideia avançar
}

interface PlannedIdea {
  key: number;
  authorKey: number;
  title: string;
  description: string;
  status: IdeaStatus;
  submittedAt: Date;
  approvedAt: Date | null;
  implementedAt: Date | null;
  rejectedAt: Date | null;
  category: IdeaCategory;
  summary: string;
}

interface PlannedEvent {
  key: number;
  userKey: number;
  ideaKey: number | null;
  eventType: ScoreEventType;
  points: number;
  occurredAt: Date;
  justification: string | null;
  reversedEventKey: number | null;
}

/** Contrai preposição + artigo ("de o" -> "do", "de a" -> "da"). */
function contract(value: string): string {
  return value.replace(/\bde o /g, 'do ').replace(/\bde a /g, 'da ');
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

/** Resumo de uma linha derivado do título (sem IA, determinístico). */
function heuristicSummary(category: IdeaCategory, title: string): string {
  return `${SUMMARY_PREFIX[category]}: ${lowerFirst(title)}.`;
}

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function planUsers(rng: SeededRandom): PlannedUser[] {
  const users: PlannedUser[] = [];
  const firstNames = rng.shuffle(FIRST_NAMES);
  const lastNames = rng.shuffle(LAST_NAMES);
  const emails = new Set<string>();
  const total = DEPARTMENTS.length * USERS_PER_DEPARTMENT;

  for (let i = 0; i < total; i++) {
    const first = firstNames[i % firstNames.length];
    const last = lastNames[(i * 7) % lastNames.length];
    let email = stripAccents(`${first}.${last}`).toLowerCase() + '@example.com';
    if (emails.has(email)) email = email.replace('@', `${i}@`);
    emails.add(email);

    const isNewHire = i >= total - NEW_HIRES;
    // Distribuição desigual: poucos "power users", cauda longa de pouco ativos.
    const activity = isNewHire ? 0 : 0.2 + Math.pow(rng.next(), 3) * 6;
    users.push({
      key: i,
      name: `${first} ${last}`,
      email,
      department: DEPARTMENTS[i % DEPARTMENTS.length],
      role: UserRole.USER,
      createdAt: isNewHire
        ? addDays(REFERENCE_DATE, -rng.int(3, 10))
        : addDays(WINDOW_START, -rng.int(30, 720)),
      activity,
      quality: 0.6 + rng.next() * 0.8,
    });
  }

  users.push({
    key: total,
    name: 'Administrador do Programa',
    email: 'admin@example.com',
    department: 'Operações',
    role: UserRole.ADMIN,
    createdAt: addDays(WINDOW_START, -400),
    activity: 0,
    quality: 0,
  });
  return users;
}

function planIdeas(rng: SeededRandom, users: PlannedUser[]): PlannedIdea[] {
  const authors = users.filter((u) => u.activity > 0);
  const windowDays = Math.floor(
    (REFERENCE_DATE.getTime() - WINDOW_START.getTime()) / DAY_MS,
  );
  const drafts: Omit<PlannedIdea, 'key'>[] = [];

  for (let i = 0; i < IDEA_COUNT; i++) {
    // Os primeiros N garantem pelo menos uma ideia por colaborador ativo.
    const author =
      i < authors.length
        ? authors[i]
        : rng.weighted(authors, authors.map((a) => a.activity));

    const submittedAt = atBusinessHour(
      rng,
      avoidEmptyMonth(addDays(WINDOW_START, rng.int(0, windowDays - 1))),
    );

    // Desfecho pretendido; a data de referência pode "cortar" o ciclo.
    const roll = rng.next() / author.quality;
    const target: IdeaStatus =
      roll < 0.25
        ? IdeaStatus.IMPLEMENTED
        : roll < 0.55
          ? IdeaStatus.APPROVED_FOR_EVALUATION
          : roll < 0.7
            ? IdeaStatus.REJECTED
            : IdeaStatus.SUBMITTED;

    let status: IdeaStatus = IdeaStatus.SUBMITTED;
    let approvedAt: Date | null = null;
    let implementedAt: Date | null = null;
    let rejectedAt: Date | null = null;

    if (target === IdeaStatus.REJECTED) {
      const at = atBusinessHour(
        rng,
        avoidEmptyMonth(addDays(submittedAt, rng.int(5, 30))),
      );
      if (at <= REFERENCE_DATE) {
        status = IdeaStatus.REJECTED;
        rejectedAt = at;
      }
    } else if (target !== IdeaStatus.SUBMITTED) {
      const approved = atBusinessHour(
        rng,
        avoidEmptyMonth(addDays(submittedAt, rng.int(3, 25))),
      );
      if (approved <= REFERENCE_DATE) {
        status = IdeaStatus.APPROVED_FOR_EVALUATION;
        approvedAt = approved;
        if (target === IdeaStatus.IMPLEMENTED) {
          const implemented = atBusinessHour(
            rng,
            avoidEmptyMonth(addDays(approved, rng.int(20, 90))),
          );
          if (implemented <= REFERENCE_DATE) {
            status = IdeaStatus.IMPLEMENTED;
            implementedAt = implemented;
          }
        }
      }
    }

    // Atrasos mínimos de 3+ dias garantem submitted < approved < implemented.

    const action = rng.pick(IDEA_ACTIONS);
    const subject = rng.pick(IDEA_SUBJECTS);
    const means = rng.pick(IDEA_MEANS);
    const title = contract(`${action} ${subject.text} ${means}`);
    drafts.push({
      authorKey: author.key,
      title,
      description: contract(
        `Proposta para ${action.toLowerCase()} ${subject.text} ${means}, reduzindo retrabalho e tempo de resposta da área de ${author.department}.`,
      ),
      category: subject.category,
      summary: heuristicSummary(subject.category, title),
      status,
      submittedAt,
      approvedAt,
      implementedAt,
      rejectedAt,
    });
  }

  // Ids crescentes na ordem de envio.
  return drafts
    .map((d, i) => ({ d, i }))
    .sort(
      (a, b) =>
        a.d.submittedAt.getTime() - b.d.submittedAt.getTime() || a.i - b.i,
    )
    .map(({ d }, key) => ({ key, ...d }));
}

function planEvents(
  rng: SeededRandom,
  users: PlannedUser[],
  ideas: PlannedIdea[],
  weights: Record<AutomaticEventType, number>,
): PlannedEvent[] {
  const events: PlannedEvent[] = [];
  const push = (e: Omit<PlannedEvent, 'key'>): PlannedEvent => {
    const event = { key: events.length, ...e };
    events.push(event);
    return event;
  };

  // 1) Eventos automáticos coerentes com o status (points = snapshot do peso).
  for (const idea of ideas) {
    const auto = (eventType: AutomaticEventType, occurredAt: Date) =>
      push({
        userKey: idea.authorKey,
        ideaKey: idea.key,
        eventType,
        points: weights[eventType],
        occurredAt,
        justification: null,
        reversedEventKey: null,
      });
    auto(ScoreEventType.IDEA_SUBMITTED, idea.submittedAt);
    if (idea.approvedAt) auto(ScoreEventType.IDEA_APPROVED, idea.approvedAt);
    if (idea.implementedAt) {
      auto(ScoreEventType.IDEA_IMPLEMENTED, idea.implementedAt);
    }
  }

  const activeUsers = users.filter((u) => u.activity > 0);
  const safeDate = (base: Date, minDays: number, maxDays: number): Date | null => {
    const d = atBusinessHour(
      rng,
      avoidEmptyMonth(addDays(base, rng.int(minDays, maxDays))),
    );
    // Nada depois da referência nem no mês do empate (fechado no passo 4).
    if (d > REFERENCE_DATE || isSameUtcMonth(d, TIE_MONTH)) return null;
    return d;
  };

  // 2) Ajustes manuais (positivos e negativos).
  const adjustments: PlannedEvent[] = [];
  let attempts = 0;
  while (adjustments.length < 8 && attempts < 100) {
    attempts++;
    const user = rng.pick(activeUsers);
    const positive = adjustments.length % 3 !== 2; // ~2/3 positivos
    const at = safeDate(WINDOW_START, 0, 330);
    if (!at) continue;
    adjustments.push(
      push({
        userKey: user.key,
        ideaKey: null,
        eventType: ScoreEventType.MANUAL_ADJUSTMENT,
        points: positive ? rng.pick([20, 30, 50, 100]) : -rng.pick([10, 20]),
        occurredAt: at,
        justification: positive
          ? rng.pick(ADJUSTMENT_REASONS_POSITIVE)
          : rng.pick(ADJUSTMENT_REASONS_NEGATIVE),
        reversedEventKey: null,
      }),
    );
  }

  // 3) Estornos: 3 de eventos automáticos e 1 de ajuste manual.
  const reversed = new Set<number>();
  const reverse = (original: PlannedEvent, justification: string): boolean => {
    if (reversed.has(original.key)) return false;
    const at = safeDate(original.occurredAt, 5, 20);
    if (!at) return false;
    reversed.add(original.key);
    push({
      userKey: original.userKey,
      ideaKey: original.ideaKey,
      eventType: ScoreEventType.REVERSAL,
      points: -original.points,
      occurredAt: at,
      justification,
      reversedEventKey: original.key,
    });
    return true;
  };

  const reversalPlan: [ScoreEventType, string][] = [
    [ScoreEventType.IDEA_SUBMITTED, 'Estorno: ideia idêntica a outra já enviada pelo mesmo autor'],
    [ScoreEventType.IDEA_APPROVED, 'Estorno: aprovação registrada por engano pelo comitê'],
    [ScoreEventType.IDEA_IMPLEMENTED, 'Estorno: implantação revertida após falha em produção'],
  ];
  for (const [type, reason] of reversalPlan) {
    const candidates = events.filter((e) => e.eventType === type);
    for (let tries = 0; tries < 50; tries++) {
      if (reverse(rng.pick(candidates), reason)) break;
    }
  }
  for (const adjustment of adjustments.filter((a) => a.points > 0)) {
    if (reverse(adjustment, 'Estorno: ajuste lançado em duplicidade pelo administrador')) {
      break;
    }
  }

  // 4) Empate no 1º lugar do mês do empate, fechado com ajuste auditado.
  const totals = new Map<number, number>();
  for (const e of events) {
    if (isSameUtcMonth(e.occurredAt, TIE_MONTH)) {
      totals.set(e.userKey, (totals.get(e.userKey) ?? 0) + e.points);
    }
  }
  const ranked = [...totals.entries()].sort(
    (a, b) => b[1] - a[1] || a[0] - b[0],
  );
  if (ranked.length >= 2 && ranked[0][1] !== ranked[1][1]) {
    const [, leaderPoints] = ranked[0];
    const [secondKey, secondPoints] = ranked[1];
    push({
      userKey: secondKey,
      ideaKey: null,
      eventType: ScoreEventType.MANUAL_ADJUSTMENT,
      points: leaderPoints - secondPoints,
      occurredAt: new Date(TIE_MONTH_START.getTime() + 19 * DAY_MS + 15 * 3_600_000),
      justification:
        'Bônus por coordenação do desafio de inovação do mês, aprovado pelo comitê',
      reversedEventKey: null,
    });
  }

  return events;
}

/**
 * Estado da classificação de uma ideia no seed (respeita ideas_ai_state_chk):
 * - as AI_PENDING_RECENT mais recentes: PENDING (tudo nulo);
 * - a(s) AI_FAILED_RECENT seguinte(s): FAILED (sem categoria/resumo, com
 *   ai_processed_at da tentativa e o provider tentado);
 * - demais: COMPLETED pela heurística, processada minutos após o envio.
 */
function aiStateFor(idea: PlannedIdea, total: number) {
  const fromNewest = total - 1 - idea.key;
  const processedAt = new Date(
    idea.submittedAt.getTime() + (1 + (idea.key % 5)) * 60_000,
  );
  if (fromNewest < AI_PENDING_RECENT) {
    return {
      aiStatus: IdeaAiStatus.PENDING,
      category: null,
      summary: null,
      aiProvider: null,
      aiProcessedAt: null,
    };
  }
  if (fromNewest < AI_PENDING_RECENT + AI_FAILED_RECENT) {
    return {
      aiStatus: IdeaAiStatus.FAILED,
      category: null,
      summary: null,
      aiProvider: AI_PROVIDER_SEED,
      aiProcessedAt: processedAt,
    };
  }
  return {
    aiStatus: IdeaAiStatus.COMPLETED,
    category: idea.category,
    summary: idea.summary,
    aiProvider: AI_PROVIDER_SEED,
    aiProcessedAt: processedAt,
  };
}

// ---------------------------------------------------------------------------
// Persistência
// ---------------------------------------------------------------------------

async function main(prisma: PrismaClient): Promise<void> {
  if (Number.isNaN(REFERENCE_DATE.getTime())) {
    throw new Error('SEED_REFERENCE_DATE inválida');
  }
  const rng = new SeededRandom(RANDOM_SEED);

  const users = planUsers(rng);
  const ideas = planIdeas(rng, users);
  const weights = { ...DEFAULT_SCORING_WEIGHTS };
  const events = planEvents(rng, users, ideas, weights);

  console.log(
    `Seed: referência ${REFERENCE_DATE.toISOString()}, seed ${RANDOM_SEED}, janela desde ${WINDOW_START.toISOString().slice(0, 10)}`,
  );
  await resetDatabase(prisma);

  // Usuários (ids = key + 1 graças ao RESTART IDENTITY + inserção ordenada).
  const userIds = new Map<number, number>();
  for (const u of users) {
    const created = await prisma.user.create({
      data: {
        email: u.email,
        name: u.name,
        department: u.department,
        role: u.role,
        createdAt: u.createdAt,
        updatedAt: u.createdAt,
      },
    });
    userIds.set(u.key, created.id);
  }
  const adminId = userIds.get(users[users.length - 1].key)!;

  // Regras de pontuação (pesos padrão).
  for (const [eventType, points] of Object.entries(weights) as [
    AutomaticEventType,
    number,
  ][]) {
    await prisma.scoringRule.create({
      data: {
        eventType,
        points,
        description: `Peso padrão de ${eventType}`,
        createdAt: WINDOW_START,
        updatedAt: WINDOW_START,
      },
    });
  }

  // Ideias no estado final, com a classificação (ver aiStateFor).
  const ideaIds = new Map<number, number>();
  for (const i of ideas) {
    const lastChange =
      i.implementedAt ?? i.rejectedAt ?? i.approvedAt ?? i.submittedAt;
    const ai = aiStateFor(i, ideas.length);
    const created = await prisma.idea.create({
      data: {
        authorId: userIds.get(i.authorKey)!,
        title: i.title,
        description: i.description,
        status: i.status,
        submittedAt: i.submittedAt,
        approvedAt: i.approvedAt,
        implementedAt: i.implementedAt,
        rejectedAt: i.rejectedAt,
        ...ai,
        createdAt: i.submittedAt,
        updatedAt: lastChange,
      },
    });
    ideaIds.set(i.key, created.id);
  }

  // Eventos em ordem cronológica, cada um na sua transação
  // (evento + upsert incremental do agregado + auditoria se manual).
  const ordered = [...events].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || a.key - b.key,
  );
  const eventIds = new Map<number, number>();
  for (const e of ordered) {
    const manual = e.justification !== null;
    const reversedEventId =
      e.reversedEventKey === null ? null : eventIds.get(e.reversedEventKey);
    if (reversedEventId === undefined) {
      throw new Error(`Evento estornado ${e.reversedEventKey} ainda não gravado`);
    }
    const created = await recordScoreEventInTransaction(
      prisma,
      {
        userId: userIds.get(e.userKey)!,
        ideaId: e.ideaKey === null ? null : ideaIds.get(e.ideaKey)!,
        eventType: e.eventType,
        points: e.points,
        occurredAt: e.occurredAt,
        justification: e.justification,
        createdById: manual ? adminId : null,
        reversedEventId,
        recordedAt: e.occurredAt,
      },
      manual ? (event) => scoreAuditEntry(event, adminId) : undefined,
    );
    eventIds.set(e.key, created.id);
  }

  await printSummary(prisma);
}

async function printSummary(prisma: PrismaClient): Promise<void> {
  const [users, ideasByStatus, eventsByType, monthlyRows, audits, ideasByAi] =
    await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: true, orderBy: { role: 'asc' } }),
      prisma.idea.groupBy({ by: ['status'], _count: true, orderBy: { status: 'asc' } }),
      prisma.scoreEvent.groupBy({
        by: ['eventType'],
        _count: true,
        _sum: { points: true },
        orderBy: { eventType: 'asc' },
      }),
      prisma.userMonthlyScore.count(),
      prisma.auditLog.count(),
      prisma.idea.groupBy({
        by: ['aiStatus', 'category'],
        _count: true,
        orderBy: [{ aiStatus: 'asc' }, { category: 'asc' }],
      }),
    ]);
  console.log('users:', users.map((u) => `${u.role}=${u._count}`).join(' '));
  console.log('ideas:', ideasByStatus.map((i) => `${i.status}=${i._count}`).join(' '));
  console.log(
    'score_events:',
    eventsByType
      .map((e) => `${e.eventType}=${e._count} (${e._sum.points ?? 0} pts)`)
      .join(' '),
  );
  console.log(`user_monthly_scores: ${monthlyRows} linhas; audit_logs: ${audits}`);
  console.log(
    'ideas (ai):',
    ideasByAi
      .map((i) => `${i.aiStatus}/${i.category ?? '-'}=${i._count}`)
      .join(' '),
  );
  console.log(
    `Mês sem eventos: ${EMPTY_MONTH_START.toISOString().slice(0, 7)}; mês com empate no 1º lugar: ${TIE_MONTH.year}-${String(TIE_MONTH.month).padStart(2, '0')}`,
  );
}

const prisma = createPrismaClient();
main(prisma)
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
