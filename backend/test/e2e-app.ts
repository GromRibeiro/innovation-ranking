import { ConsoleLogger, type INestApplication } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

/** Ids fixos do seed determinístico (RESTART IDENTITY + seed 42). */
export const SEED = {
  adminId: 31,
  /** Empatados com 230 pontos em ago/2026; 6 alcançou o total antes (22/08). */
  tie: { firstUserId: 6, secondUserId: 5, points: 230, year: 2026, month: 8 },
  /** Mês sem eventos ("recesso coletivo"). */
  emptyMonth: { year: 2025, month: 12 },
} as const;

export interface E2eContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  server: App;
}

/**
 * Sobe a aplicação completa contra o banco de teste. `override` permite trocar
 * providers (ex.: o AiProvider por um cliente falso do SDK) sem tocar em src/.
 */
export async function createE2eApp(
  override: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<E2eContext> {
  const moduleRef = await override(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: new ConsoleLogger({ logLevels: ['error'] }),
  });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService), server: app.getHttpServer() };
}

export async function loginAs(server: App, userId: number): Promise<string> {
  const res = await request(server)
    .post('/api/auth/login')
    .send({ userId })
    .expect(200);
  return (res.body as { accessToken: string }).accessToken;
}

export function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}
