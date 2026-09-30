import { Injectable } from '@nestjs/common';
import {
  buildPage,
  resolvePageRequest,
  type Page,
} from '../common/pagination/pagination';
import { containsPattern } from '../common/text/search';
import { AdminUsersRepository } from './admin-users.repository';
import type { AdminUserSummary } from './admin.types';

export interface AdminUsersQuery {
  /** Trecho de nome, e-mail ou departamento (case/acento-insensitive). */
  search?: string;
  page?: number;
  pageSize?: number;
}

/** Lista de usuários da área admin (somente leitura, sem justificativa). */
@Injectable()
export class AdminUsersService {
  constructor(private readonly users: AdminUsersRepository) {}

  async list(query: AdminUsersQuery): Promise<Page<AdminUserSummary>> {
    const pageRequest = resolvePageRequest(query);
    const { items, total } = await this.users.findPage(
      containsPattern(query.search),
      pageRequest.skip,
      pageRequest.pageSize,
    );
    return buildPage(items, total, pageRequest);
  }
}
