import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import type {
  AuditEntry,
  AuditLogFilters,
  AuditLogRecord,
} from './audit.types';

const AUDIT_SELECT = {
  id: true,
  action: true,
  targetType: true,
  targetId: true,
  justification: true,
  payload: true,
  createdAt: true,
  actor: { select: { id: true, name: true } },
} as const;

/** audit_logs é append-only (trigger audit_logs_immutable): só INSERT e SELECT. */
@Injectable()
export class AuditLogsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Grava a auditoria na MESMA transação da ação administrativa. */
  async create(
    tx: TransactionContext,
    entry: AuditEntry,
    recordedAt: Date,
  ): Promise<{ id: number }> {
    return tx.auditLog.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        justification: entry.justification,
        payload: entry.payload ?? Prisma.JsonNull,
        createdAt: recordedAt,
      },
      select: { id: true },
    });
  }

  /**
   * Página ordenada por created_at DESC (índice audit_logs_created_at_idx; com
   * alvo, audit_logs_target_type_target_id_created_at_idx).
   */
  async findPage(
    filters: AuditLogFilters,
    skip: number,
    take: number,
  ): Promise<{ items: AuditLogRecord[]; total: number }> {
    const where = {
      ...(filters.action ? { action: filters.action } : {}),
      ...(filters.targetType ? { targetType: filters.targetType } : {}),
      ...(filters.targetId !== undefined ? { targetId: filters.targetId } : {}),
      ...(filters.from || filters.to
        ? {
            createdAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lt: filters.to } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        select: AUDIT_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total };
  }
}
