import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  DepartmentTotals,
  EventTypeTotals,
  IdeaBreakdownRow,
  PeriodTotals,
  RankingPeriod,
} from './ranking.types';

interface TotalsSqlRow {
  points: number;
  participants: number;
}

interface EventTypeSqlRow {
  event_type: EventTypeTotals['eventType'];
  events: number;
  points: number;
}

interface DepartmentSqlRow {
  department: string;
  points: number;
  participants: number;
}

/**
 * Leituras AGREGADAS para os insights (nenhuma consulta devolve dados
 * individuais). Usuários ADMIN ficam de fora, como no ranking.
 * - totais e departamentos: agregado user_monthly_scores (índice year/month);
 * - pontos por tipo: ledger no intervalo (índice score_events.occurred_at);
 * - ideias: enviadas no intervalo (submitted_at), por categoria e status.
 */
@Injectable()
export class RankingInsightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPeriodTotals(period: RankingPeriod): Promise<PeriodTotals> {
    const rows = await this.prisma.$queryRaw<TotalsSqlRow[]>`
      SELECT COALESCE(SUM(m."total_points"), 0)::int AS points,
             COUNT(DISTINCT m."user_id")::int AS participants
      FROM "user_monthly_scores" m
      JOIN "users" u ON u."id" = m."user_id"
      WHERE ${monthFilter(period)} AND u."role" <> 'ADMIN'`;
    return {
      points: rows[0]?.points ?? 0,
      participants: rows[0]?.participants ?? 0,
    };
  }

  async findPointsByEventType(
    period: RankingPeriod,
  ): Promise<EventTypeTotals[]> {
    const rows = await this.prisma.$queryRaw<EventTypeSqlRow[]>`
      SELECT e."event_type"::text AS event_type,
             COUNT(*)::int AS events,
             COALESCE(SUM(e."points"), 0)::int AS points
      FROM "score_events" e
      JOIN "users" u ON u."id" = e."user_id"
      WHERE e."occurred_at" >= ${period.start} AND e."occurred_at" < ${period.end}
        AND u."role" <> 'ADMIN'
      GROUP BY e."event_type"`;
    return rows.map((row) => ({
      eventType: row.event_type,
      events: row.events,
      points: row.points,
    }));
  }

  async findIdeaBreakdown(period: RankingPeriod): Promise<IdeaBreakdownRow[]> {
    const groups = await this.prisma.idea.groupBy({
      by: ['category', 'status'],
      where: {
        submittedAt: { gte: period.start, lt: period.end },
        author: { role: { not: 'ADMIN' } },
      },
      _count: { _all: true },
    });
    return groups.map((group) => ({
      category: group.category,
      status: group.status,
      count: group._count._all,
    }));
  }

  async findDepartmentTotals(
    period: RankingPeriod,
  ): Promise<DepartmentTotals[]> {
    const rows = await this.prisma.$queryRaw<DepartmentSqlRow[]>`
      SELECT u."department",
             COALESCE(SUM(m."total_points"), 0)::int AS points,
             COUNT(DISTINCT m."user_id")::int AS participants
      FROM "user_monthly_scores" m
      JOIN "users" u ON u."id" = m."user_id"
      WHERE ${monthFilter(period)} AND u."role" <> 'ADMIN'
      GROUP BY u."department"
      ORDER BY points DESC, u."department" ASC`;
    return rows.map((row) => ({
      department: row.department,
      points: row.points,
      participants: row.participants,
    }));
  }
}

function monthFilter(period: RankingPeriod): Prisma.Sql {
  return period.month === null
    ? Prisma.sql`m."year" = ${period.year}`
    : Prisma.sql`m."year" = ${period.year} AND m."month" = ${period.month}`;
}
