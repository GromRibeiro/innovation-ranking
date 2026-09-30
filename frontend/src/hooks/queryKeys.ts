import type { AdminUsersParams, AuditLogsParams } from '../services/adminApi'
import type { RankingParams } from '../services/api'
import type { RankingInsightsParams } from '../services/insightsApi'

/** Chaves do TanStack Query. Ações de admin devem invalidar `rankingKeys.all`. */
export const rankingKeys = {
  all: ['ranking'] as const,
  list: (params: RankingParams) =>
    [
      'ranking',
      'list',
      {
        period: params.period,
        year: params.year ?? null,
        month: params.month ?? null,
        limit: params.limit ?? null,
      },
    ] as const,
  periods: () => ['ranking', 'periods'] as const,
  /** Resumo do período (sem limit). Fica sob o prefixo "ranking" e é invalidado junto. */
  insights: (params: RankingInsightsParams) =>
    ['ranking', 'insights', { period: params.period, year: params.year ?? null, month: params.month ?? null }] as const,
}

/** Lista pública do seletor de login. */
export const authKeys = {
  users: () => ['auth', 'users'] as const,
}

/** Ideias do usuário logado (a chave inclui o id para não misturar sessões). */
export const ideaKeys = {
  all: ['ideas'] as const,
  mine: (userId: number) => ['ideas', 'mine', userId] as const,
}

/** Extrato por usuário: `historyKeys.user(id)` invalida todas as páginas dele. */
export const historyKeys = {
  all: ['history'] as const,
  user: (userId: number) => ['history', userId] as const,
  page: (userId: number, page: number, pageSize: number) =>
    ['history', userId, { page, pageSize }] as const,
}

export const adminKeys = {
  all: ['admin'] as const,
  users: () => ['admin', 'users'] as const,
  userList: (params: AdminUsersParams) =>
    [
      'admin',
      'users',
      { search: params.search?.trim() ?? '', page: params.page ?? 1, pageSize: params.pageSize ?? null },
    ] as const,
  rules: () => ['admin', 'scoring-rules'] as const,
  audit: () => ['admin', 'audit-logs'] as const,
  auditList: (params: AuditLogsParams) =>
    [
      'admin',
      'audit-logs',
      {
        action: params.action ?? null,
        targetType: params.targetType ?? null,
        targetId: params.targetId ?? null,
        from: params.from ?? null,
        to: params.to ?? null,
        page: params.page ?? 1,
        pageSize: params.pageSize ?? null,
      },
    ] as const,
}

/** Prefixos que dependem do usuário logado: removidos do cache ao sair. */
export const userScopedKeys = [ideaKeys.all, historyKeys.all, adminKeys.all] as const
