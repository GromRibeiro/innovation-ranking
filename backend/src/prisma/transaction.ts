import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from './prisma.service';

/**
 * Contexto transacional opaco para os services: eles apenas o repassam aos
 * repositories, sem chamar o Prisma diretamente.
 */
export type TransactionContext = Prisma.TransactionClient;

/** Opções da transação interativa (ex.: timeout maior para rotinas em lote). */
export interface TransactionOptions {
  /** Tempo máximo da transação em ms (padrão do Prisma: 5000). */
  timeoutMs?: number;
  /** Tempo máximo para obter uma conexão do pool em ms (padrão: 2000). */
  maxWaitMs?: number;
}

/**
 * Unit of work da camada de persistência. Os services delimitam a transação
 * (caso de uso) e os repositories executam as operações dentro dela, o que
 * garante "evento + agregado mensal (+ ideia) na mesma transação".
 */
@Injectable()
export class TransactionRunner {
  constructor(private readonly prisma: PrismaService) {}

  run<T>(
    work: (tx: TransactionContext) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    if (!options) return this.prisma.$transaction((tx) => work(tx));
    return this.prisma.$transaction((tx) => work(tx), {
      ...(options.timeoutMs !== undefined ? { timeout: options.timeoutMs } : {}),
      ...(options.maxWaitMs !== undefined ? { maxWait: options.maxWaitMs } : {}),
    });
  }
}
