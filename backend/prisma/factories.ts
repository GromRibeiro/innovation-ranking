/**
 * Factories para testes de integração/E2E (banco real).
 *
 * Uso típico (Jest):
 *
 *   const prisma = createPrismaClient(process.env.DATABASE_URL);
 *   beforeEach(() => resetDatabase(prisma));
 *   afterAll(() => prisma.$disconnect());
 *
 *   await seedScoringRules(prisma);                     // 10 / 50 / 200
 *   const user = await createUser(prisma, { department: 'Produto' });
 *   const idea = await createIdea(prisma, { authorId: user.id });
 *   await createScoreEvent(prisma, { userId: user.id, ideaId: idea.id });
 *   const admin = await createAdmin(prisma);
 *   const adj = await createManualAdjustment(prisma, { userId: user.id, points: -5, adminId: admin.id });
 *   await createReversal(prisma, { eventId: adj.id, adminId: admin.id });
 *
 * Toda função que grava evento usa `recordScoreEventInTransaction`: o evento,
 * o upsert em user_monthly_scores e (se manual) o audit_log vão na MESMA
 * transação, exatamente como a aplicação deve fazer.
 *
 * Datas: por padrão os eventos usam FIXTURE_REFERENCE_DATE (fixa) para que os
 * testes sejam determinísticos; passe `occurredAt` para testar "mês atual".
 */
import {
  IdeaAiStatus,
  IdeaCategory,
  IdeaStatus,
  ScoreEventType,
  UserRole,
  type Idea,
  type PrismaClient,
  type ScoreEvent,
  type ScoringRule,
  type User,
} from '../src/generated/prisma/client';
import {
  isAutomaticEventType,
  recordScoreEventInTransaction,
  scoreAuditEntry,
  type AutomaticEventType,
} from './lib/record-score-event';

export { createPrismaClient } from './lib/prisma-client';
export {
  recordScoreEvent,
  recordScoreEventInTransaction,
  monthKeyUtc,
} from './lib/record-score-event';

export const DEFAULT_SCORING_WEIGHTS: Record<AutomaticEventType, number> = {
  IDEA_SUBMITTED: 10,
  IDEA_APPROVED: 50,
  IDEA_IMPLEMENTED: 200,
};

export const FIXTURE_REFERENCE_DATE = new Date('2026-01-15T12:00:00.000Z');

const DEFAULT_JUSTIFICATION = 'Ajuste criado pela factory de testes';

let sequence = 0;
function nextSeq(): number {
  sequence += 1;
  return sequence;
}

/**
 * Limpa todas as tabelas e reinicia as sequences (ids voltam a 1).
 * TRUNCATE não dispara os triggers FOR EACH ROW de imutabilidade, por isso
 * é o único jeito suportado de limpar score_events/audit_logs.
 * NUNCA use contra um banco que não seja de desenvolvimento/teste.
 */
export async function resetDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "audit_logs", "score_events", "user_monthly_scores", "ideas", "scoring_rules", "users" RESTART IDENTITY CASCADE',
  );
  sequence = 0;
}

/** Insere (ou redefine) os pesos padrão; `overrides` troca pesos específicos. */
export async function seedScoringRules(
  prisma: PrismaClient,
  overrides: Partial<Record<AutomaticEventType, number>> = {},
): Promise<ScoringRule[]> {
  const rules: ScoringRule[] = [];
  for (const [eventType, defaultPoints] of Object.entries(
    DEFAULT_SCORING_WEIGHTS,
  ) as [AutomaticEventType, number][]) {
    const points = overrides[eventType] ?? defaultPoints;
    rules.push(
      await prisma.scoringRule.upsert({
        where: { eventType },
        create: { eventType, points },
        update: { points },
      }),
    );
  }
  return rules;
}

export type CreateUserInput = Partial<
  Pick<User, 'email' | 'name' | 'department' | 'role' | 'createdAt'>
>;

export async function createUser(
  prisma: PrismaClient,
  overrides: CreateUserInput = {},
): Promise<User> {
  const n = nextSeq();
  return prisma.user.create({
    data: {
      email: overrides.email ?? `user${n}@example.com`,
      name: overrides.name ?? `Usuário Teste ${n}`,
      department: overrides.department ?? 'Engenharia',
      role: overrides.role ?? UserRole.USER,
      createdAt: overrides.createdAt ?? FIXTURE_REFERENCE_DATE,
    },
  });
}

export async function createAdmin(
  prisma: PrismaClient,
  overrides: CreateUserInput = {},
): Promise<User> {
  const n = nextSeq();
  return createUser(prisma, {
    email: `admin${n}@example.com`,
    name: `Admin Teste ${n}`,
    department: 'Operações',
    ...overrides,
    role: UserRole.ADMIN,
  });
}

export type CreateIdeaInput = Partial<
  Pick<
    Idea,
    | 'authorId'
    | 'title'
    | 'description'
    | 'status'
    | 'submittedAt'
    | 'approvedAt'
    | 'implementedAt'
    | 'rejectedAt'
    | 'aiStatus'
    | 'category'
    | 'summary'
    | 'aiProvider'
    | 'aiProcessedAt'
  >
>;

/**
 * Campos de IA coerentes com ideas_ai_state_chk para o `aiStatus` pedido.
 * Overrides explícitos (inclusive `null`) prevalecem, o que permite montar
 * estados inválidos de propósito para testar o CHECK.
 */
function aiFieldsFor(overrides: CreateIdeaInput, processedDefault: Date) {
  const aiStatus = overrides.aiStatus ?? IdeaAiStatus.PENDING;
  const completed = aiStatus === IdeaAiStatus.COMPLETED;
  const pick = <K extends 'category' | 'summary' | 'aiProvider' | 'aiProcessedAt'>(
    key: K,
    fallback: Idea[K],
  ): Idea[K] => (overrides[key] !== undefined ? (overrides[key] as Idea[K]) : fallback);
  return {
    aiStatus,
    category: pick('category', completed ? IdeaCategory.OTHER : null),
    summary: pick('summary', completed ? 'Resumo gerado pela factory de testes.' : null),
    aiProvider: pick('aiProvider', aiStatus === IdeaAiStatus.PENDING ? null : 'heuristic'),
    aiProcessedAt: pick(
      'aiProcessedAt',
      aiStatus === IdeaAiStatus.PENDING ? null : processedDefault,
    ),
  };
}

/**
 * Cria só a ideia (sem eventos). As datas das etapas são preenchidas
 * automaticamente de acordo com o status para satisfazer o CHECK
 * ideas_status_dates_chk. Se `authorId` não for informado, cria um usuário.
 *
 * Classificação por IA: padrão `aiStatus = PENDING` (campos de IA nulos),
 * como a API cria. Com `aiStatus: COMPLETED` os demais campos recebem
 * defaults (category OTHER, summary fixo, provider 'heuristic',
 * aiProcessedAt = submittedAt); com `FAILED`, category/summary nulos,
 * provider 'heuristic' e aiProcessedAt = submittedAt. Todos sobrescrevíveis.
 */
export async function createIdea(
  prisma: PrismaClient,
  overrides: CreateIdeaInput = {},
): Promise<Idea> {
  const authorId = overrides.authorId ?? (await createUser(prisma)).id;
  const status = overrides.status ?? IdeaStatus.SUBMITTED;
  const submittedAt = overrides.submittedAt ?? FIXTURE_REFERENCE_DATE;
  const needsApproval =
    status === IdeaStatus.APPROVED_FOR_EVALUATION ||
    status === IdeaStatus.IMPLEMENTED;
  const n = nextSeq();

  return prisma.idea.create({
    data: {
      authorId,
      title: overrides.title ?? `Ideia de teste ${n}`,
      description: overrides.description ?? 'Descrição gerada pela factory.',
      status,
      submittedAt,
      approvedAt:
        overrides.approvedAt ?? (needsApproval ? submittedAt : null),
      implementedAt:
        overrides.implementedAt ??
        (status === IdeaStatus.IMPLEMENTED ? submittedAt : null),
      rejectedAt:
        overrides.rejectedAt ??
        (status === IdeaStatus.REJECTED ? submittedAt : null),
      ...aiFieldsFor(overrides, submittedAt),
      createdAt: submittedAt,
    },
  });
}

export interface CreateScoreEventInput {
  userId?: number;
  ideaId?: number | null;
  eventType?: ScoreEventType;
  /** Padrão: peso atual em scoring_rules (ou DEFAULT_SCORING_WEIGHTS). */
  points?: number;
  occurredAt?: Date;
  justification?: string | null;
  createdById?: number | null;
  reversedEventId?: number | null;
}

/**
 * Grava um evento qualquer (evento + agregado na mesma transação; audit_log
 * também, se for MANUAL_ADJUSTMENT/REVERSAL). Padrão: IDEA_SUBMITTED de uma
 * ideia nova de um usuário novo. Para eventos manuais, prefira
 * createManualAdjustment/createReversal.
 */
export async function createScoreEvent(
  prisma: PrismaClient,
  overrides: CreateScoreEventInput = {},
): Promise<ScoreEvent> {
  const eventType = overrides.eventType ?? ScoreEventType.IDEA_SUBMITTED;
  const userId = overrides.userId ?? (await createUser(prisma)).id;
  const automatic = isAutomaticEventType(eventType);

  let ideaId = overrides.ideaId ?? null;
  if (automatic && ideaId === null) {
    ideaId = (await createIdea(prisma, { authorId: userId })).id;
  }

  let points = overrides.points;
  if (points === undefined) {
    if (!automatic) {
      throw new Error(`createScoreEvent: informe points para ${eventType}`);
    }
    const rule = await prisma.scoringRule.findUnique({ where: { eventType } });
    points = rule?.points ?? DEFAULT_SCORING_WEIGHTS[eventType];
  }

  let createdById = overrides.createdById ?? null;
  if (!automatic && createdById === null) {
    createdById = (await createAdmin(prisma)).id;
  }
  const justification =
    overrides.justification ?? (automatic ? null : DEFAULT_JUSTIFICATION);
  const occurredAt = overrides.occurredAt ?? FIXTURE_REFERENCE_DATE;

  return recordScoreEventInTransaction(
    prisma,
    {
      userId,
      ideaId,
      eventType,
      points,
      occurredAt,
      justification,
      createdById,
      reversedEventId: overrides.reversedEventId ?? null,
    },
    automatic || createdById === null
      ? undefined
      : (event) => scoreAuditEntry(event, createdById),
  );
}

export interface CreateManualAdjustmentInput {
  userId: number;
  points: number;
  adminId?: number;
  justification?: string;
  occurredAt?: Date;
  ideaId?: number | null;
}

/** MANUAL_ADJUSTMENT + agregado + audit_log (SCORE_ADJUSTMENT). */
export async function createManualAdjustment(
  prisma: PrismaClient,
  input: CreateManualAdjustmentInput,
): Promise<ScoreEvent> {
  return createScoreEvent(prisma, {
    userId: input.userId,
    ideaId: input.ideaId ?? null,
    eventType: ScoreEventType.MANUAL_ADJUSTMENT,
    points: input.points,
    createdById: input.adminId ?? null,
    justification: input.justification ?? DEFAULT_JUSTIFICATION,
    occurredAt: input.occurredAt,
  });
}

export interface CreateReversalInput {
  eventId: number;
  adminId?: number;
  justification?: string;
  /** Padrão: o mesmo occurred_at do evento estornado. */
  occurredAt?: Date;
}

/**
 * REVERSAL do evento `eventId` (points = -points original) + agregado +
 * audit_log (SCORE_REVERSAL). Um segundo estorno do mesmo evento falha com
 * violação de unicidade em reversed_event_id (P2002), útil para testar
 * "estorno duplo".
 */
export async function createReversal(
  prisma: PrismaClient,
  input: CreateReversalInput,
): Promise<ScoreEvent> {
  const original = await prisma.scoreEvent.findUniqueOrThrow({
    where: { id: input.eventId },
  });
  return createScoreEvent(prisma, {
    userId: original.userId,
    ideaId: original.ideaId,
    eventType: ScoreEventType.REVERSAL,
    points: -original.points,
    reversedEventId: original.id,
    createdById: input.adminId ?? null,
    justification: input.justification ?? 'Estorno criado pela factory de testes',
    occurredAt: input.occurredAt ?? original.occurredAt,
  });
}

/**
 * Atalho para o ciclo completo de uma ideia: cria a ideia no status final e
 * grava os eventos automáticos correspondentes (10 → 50 → 200 com os pesos
 * atuais). Útil para montar cenários de ranking.
 */
export async function createIdeaWithEvents(
  prisma: PrismaClient,
  input: {
    authorId: number;
    status: IdeaStatus;
    occurredAt?: Date;
  },
): Promise<{ idea: Idea; events: ScoreEvent[] }> {
  const at = input.occurredAt ?? FIXTURE_REFERENCE_DATE;
  const idea = await createIdea(prisma, {
    authorId: input.authorId,
    status: input.status,
    submittedAt: at,
  });
  const types: ScoreEventType[] = [ScoreEventType.IDEA_SUBMITTED];
  if (
    input.status === IdeaStatus.APPROVED_FOR_EVALUATION ||
    input.status === IdeaStatus.IMPLEMENTED
  ) {
    types.push(ScoreEventType.IDEA_APPROVED);
  }
  if (input.status === IdeaStatus.IMPLEMENTED) {
    types.push(ScoreEventType.IDEA_IMPLEMENTED);
  }
  const events: ScoreEvent[] = [];
  for (const eventType of types) {
    events.push(
      await createScoreEvent(prisma, {
        userId: input.authorId,
        ideaId: idea.id,
        eventType,
        occurredAt: at,
      }),
    );
  }
  return { idea, events };
}
