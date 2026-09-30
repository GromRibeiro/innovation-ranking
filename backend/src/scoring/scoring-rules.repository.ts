import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import type {
  AutomaticEventType,
  LockedScoringRule,
  ScoringRuleDetails,
  ScoringRuleSnapshot,
} from './scoring.types';

const RULE_DETAILS_SELECT = {
  id: true,
  eventType: true,
  points: true,
  description: true,
  updatedAt: true,
  updatedBy: { select: { id: true, name: true } },
} as const;

@Injectable()
export class ScoringRulesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Regras vigentes. Dentro de uma transação, lê o peso no mesmo instante em
   * que o evento é gravado (snapshot coerente).
   */
  findAll(
    tx: TransactionContext = this.prisma,
  ): Promise<ScoringRuleSnapshot[]> {
    return tx.scoringRule.findMany({
      select: { eventType: true, points: true },
      orderBy: { id: 'asc' },
    });
  }

  findAllDetailed(): Promise<ScoringRuleDetails[]> {
    return this.prisma.scoringRule.findMany({
      select: RULE_DETAILS_SELECT,
      orderBy: { id: 'asc' },
    });
  }

  findDetailedById(
    id: number,
    tx: TransactionContext = this.prisma,
  ): Promise<ScoringRuleDetails | null> {
    return tx.scoringRule.findUnique({
      where: { id },
      select: RULE_DETAILS_SELECT,
    });
  }

  /**
   * Lê e BLOQUEIA a regra (FOR UPDATE) até o fim da transação: duas alterações
   * simultâneas do mesmo peso são serializadas e o "valor anterior" gravado na
   * auditoria é sempre o correto.
   */
  async lockByEventType(
    tx: TransactionContext,
    eventType: AutomaticEventType,
  ): Promise<LockedScoringRule | null> {
    const rows = await tx.$queryRaw<LockedScoringRule[]>`
      SELECT "id", "event_type" AS "eventType", "points"
      FROM "scoring_rules"
      WHERE "event_type" = ${eventType}::"ScoreEventType"
      FOR UPDATE`;
    return rows[0] ?? null;
  }

  /** Novo peso: vale só para eventos futuros (score_events.points é snapshot). */
  updatePoints(
    tx: TransactionContext,
    input: { id: number; points: number; updatedById: number; updatedAt: Date },
  ): Promise<ScoringRuleDetails> {
    return tx.scoringRule.update({
      where: { id: input.id },
      data: {
        points: input.points,
        updatedById: input.updatedById,
        updatedAt: input.updatedAt,
      },
      select: RULE_DETAILS_SELECT,
    });
  }
}
