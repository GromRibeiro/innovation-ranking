import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  ForbiddenError,
  ResourceNotFoundError,
} from '../common/errors/domain-errors';
import {
  buildPage,
  resolvePageRequest,
} from '../common/pagination/pagination';
import { UsersRepository } from './users.repository';
import type { UserHistory } from './users.types';

export interface UserHistoryQuery {
  userId: number;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  /**
   * Histórico de pontuação. Usuário comum só vê o próprio; ADMIN vê qualquer
   * um. A permissão é checada ANTES da existência, para que um usuário comum
   * não descubra quais ids existem (sempre 403).
   * @throws ForbiddenError (403) e ResourceNotFoundError (404).
   */
  async getHistory(
    query: UserHistoryQuery,
    requester: AuthenticatedUser,
  ): Promise<UserHistory> {
    if (requester.role !== 'ADMIN' && requester.id !== query.userId) {
      throw new ForbiddenError(
        'Você só pode consultar o próprio histórico.',
        'FORBIDDEN_HISTORY',
      );
    }
    const profile = await this.users.findProfile(query.userId);
    if (!profile) {
      throw new ResourceNotFoundError(
        'Usuário não encontrado.',
        'USER_NOT_FOUND',
        { userId: query.userId },
      );
    }

    const pageRequest = resolvePageRequest(query);
    const [monthlyTotals, events] = await Promise.all([
      this.users.findMonthlyTotals(profile.id),
      this.users.findEventsPage(
        profile.id,
        pageRequest.skip,
        pageRequest.pageSize,
      ),
    ]);

    return {
      user: {
        id: profile.id,
        name: profile.name,
        department: profile.department,
      },
      totalPoints: monthlyTotals.reduce((sum, m) => sum + m.points, 0),
      monthlyTotals,
      events: buildPage(events.items, events.total, pageRequest),
    };
  }
}
