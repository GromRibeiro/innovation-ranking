import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

/**
 * PrismaClient (Prisma 7) com o driver adapter `@prisma/adapter-pg`.
 * Somente repositories (e o TransactionRunner) injetam este service.
 * A conexão é aberta sob demanda pelo pool do `pg`.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    const connectionString = config.get<string>('DATABASE_URL');
    if (!connectionString) {
      throw new Error('DATABASE_URL não definida (veja backend/.env.example).');
    }
    super({
      adapter: new PrismaPg({
        connectionString,
        // Falha rápido quando o banco está fora (ex.: /health), em vez de
        // aguardar indefinidamente por uma conexão.
        connectionTimeoutMillis: 5_000,
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
