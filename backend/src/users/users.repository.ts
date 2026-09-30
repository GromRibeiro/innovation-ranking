import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import type { HistoryEvent, MonthlyTotal, UserProfile } from './users.types';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Perfil sem e-mail. */
  findProfile(
    id: number,
    tx: TransactionContext = this.prisma,
  ): Promise<UserProfile | null> {
    return tx.user.findUnique({
      where: { id },
      select: { id: true, name: true, department: true, role: true },
    });
  }

  /** Totais mensais do agregado (índice único user_id, year, month). */
  async findMonthlyTotals(userId: number): Promise<MonthlyTotal[]> {
    const rows = await this.prisma.userMonthlyScore.findMany({
      where: { userId },
      select: { year: true, month: true, totalPoints: true },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
    return rows.map((r) => ({
      year: r.year,
      month: r.month,
      points: r.totalPoints,
    }));
  }

  /**
   * Eventos do ledger do usuário, mais recentes primeiro. Atendido pelo índice
   * score_events (user_id, occurred_at) em varredura reversa.
   */
  async findEventsPage(
    userId: number,
    skip: number,
    take: number,
  ): Promise<{ items: HistoryEvent[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.scoreEvent.findMany({
        where: { userId },
        select: {
          id: true,
          eventType: true,
          points: true,
          occurredAt: true,
          ideaId: true,
          justification: true,
          reversedEventId: true,
          idea: { select: { title: true } },
          reversal: { select: { id: true } },
        },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.scoreEvent.count({ where: { userId } }),
    ]);
    return {
      total,
      items: rows.map(({ idea, reversal, ...event }) => ({
        ...event,
        ideaTitle: idea?.title ?? null,
        reversedByEventId: reversal?.id ?? null,
      })),
    };
  }
}
