import type { AuditAction } from '../../services/adminApi'

export interface AuditFilterValues {
  action: AuditAction | ''
  /** AAAA-MM-DD (input date) ou vazio. */
  from: string
  to: string
}

export const EMPTY_AUDIT_FILTERS: AuditFilterValues = { action: '', from: '', to: '' }
