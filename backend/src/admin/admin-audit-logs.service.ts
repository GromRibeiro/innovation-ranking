import { Injectable } from '@nestjs/common';
import { AuditLogsRepository } from '../audit/audit-logs.repository';
import type { AuditLogFilters, AuditLogRecord } from '../audit/audit.types';
import { InvalidRequestError } from '../common/errors/domain-errors';
import {
  buildPage,
  resolvePageRequest,
  type Page,
} from '../common/pagination/pagination';
import { assertValidRange } from './admin.domain';

export interface AuditLogsQuery extends AuditLogFilters {
  page?: number;
  pageSize?: number;
}

/** Consulta paginada do log de auditoria (somente leitura, sem justificativa). */
@Injectable()
export class AdminAuditLogsService {
  constructor(private readonly audit: AuditLogsRepository) {}

  async list(query: AuditLogsQuery): Promise<Page<AuditLogRecord>> {
    if (query.targetId !== undefined && !query.targetType) {
      throw new InvalidRequestError(
        'Informe targetType junto com targetId.',
        'TARGET_TYPE_REQUIRED',
      );
    }
    assertValidRange(query.from, query.to);

    const pageRequest = resolvePageRequest(query);
    const { items, total } = await this.audit.findPage(
      {
        action: query.action,
        targetType: query.targetType,
        targetId: query.targetId,
        from: query.from,
        to: query.to,
      },
      pageRequest.skip,
      pageRequest.pageSize,
    );
    return buildPage(items, total, pageRequest);
  }
}
