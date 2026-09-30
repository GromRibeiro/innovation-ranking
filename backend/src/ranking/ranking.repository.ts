import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  MonthKey,
  RankingPeriod,
  StandingsPage,
} from './ranking.types';

interface StandingSqlRow {
  user_id: number;
  name: string;
  department: string;
  points: number;
  total_participants: number;
}

interface ReachedAtSqlRow {
  user_id: number;
  reached_at: Date;
}

/**
 * Leitura do ranking. A classificação vem SOMENTE do agregado
 * user_monthly_scores (1 linha por usuário no mês; até 12 no ano), usando o
 * índice (year, month, total_points DESC). O ledger só é lido para desempatar
 * usuários com a mesma pontuação.
 */
@Injectable()
export class RankingRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Top `limit` do período + todos os empatados com a pontuação do último
   * colocado (para o desempate decidir quem entra no corte). Usuários ADMIN
   * não participam.
   */
  async findStandings(
    period: RankingPeriod,
    limit: number,
  ): Promise<StandingsPage> {
    const standings =
      period.month === null
        ? Prisma.sql`
            SELECT m."user_id", SUM(m."total_points")::int AS points
            FROM "user_monthly_scores" m
            JOIN "users" u ON u."id" = m."user_id"
            WHERE m."year" = ${period.year} AND u."role" <> 'ADMIN'
            GROUP BY m."user_id"`
        : Prisma.sql`
            SELECT m."user_id", m."total_points" AS points
            FROM "user_monthly_scores" m
            JOIN "users" u ON u."id" = m."user_id"
            WHERE m."year" = ${period.year} AND m."month" = ${period.month}
              AND u."role" <> 'ADMIN'`;

    const rows = await this.prisma.$queryRaw<StandingSqlRow[]>`
      WITH standings AS (${standings}),
      cutoff AS (
        SELECT points FROM standings ORDER BY points DESC LIMIT 1 OFFSET ${limit - 1}
      )
      SELECT s."user_id", u."name", u."department", s.points,
             (SELECT COUNT(*) FROM standings)::int AS total_participants
      FROM standings s
      JOIN "users" u ON u."id" = s."user_id"
      WHERE NOT EXISTS (SELECT 1 FROM cutoff)
         OR s.points >= (SELECT points FROM cutoff)
      ORDER BY s.points DESC, s."user_id" ASC`;

    return {
      rows: rows.map((r) => ({
        userId: r.user_id,
        name: r.name,
        department: r.department,
        points: r.points,
      })),
      totalParticipants: rows[0]?.total_participants ?? 0,
    };
  }

  /**
   * Critério 2 do desempate: para cada usuário, o `occurred_at` do primeiro
   * evento do período em que o acumulado (ordem occurred_at, id) alcançou o
   * total final do período. Consulta restrita aos usuários empatados e ao
   * intervalo, atendida pelo índice score_events (user_id, occurred_at).
   */
  async findReachedTotalAt(
    userIds: readonly number[],
    start: Date,
    end: Date,
  ): Promise<Map<number, Date>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<ReachedAtSqlRow[]>`
      WITH ev AS (
        SELECT e."user_id", e."occurred_at",
               SUM(e."points") OVER (
                 PARTITION BY e."user_id" ORDER BY e."occurred_at", e."id"
                 ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
               ) AS running,
               SUM(e."points") OVER (PARTITION BY e."user_id") AS total
        FROM "score_events" e
        WHERE e."user_id" = ANY(${[...userIds]}::int[])
          AND e."occurred_at" >= ${start} AND e."occurred_at" < ${end}
      )
      SELECT "user_id", MIN("occurred_at") AS reached_at
      FROM ev
      WHERE running >= total
      GROUP BY "user_id"`;
    return new Map(rows.map((r) => [r.user_id, new Date(r.reached_at)]));
  }

  /** (ano, mês) que têm ao menos uma linha no agregado de um usuário não-admin. */
  findAvailablePeriods(): Promise<MonthKey[]> {
    return this.prisma.$queryRaw<MonthKey[]>`
      SELECT DISTINCT m."year", m."month"
      FROM "user_monthly_scores" m
      JOIN "users" u ON u."id" = m."user_id"
      WHERE u."role" <> 'ADMIN'
      ORDER BY m."year" DESC, m."month" DESC`;
  }
}
