import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';

/**
 * Cria um PrismaClient com o driver adapter `@prisma/adapter-pg` (Prisma 7).
 * Usado pelo seed e pelas factories de teste de integração.
 */
export function createPrismaClient(
  connectionString: string | undefined = process.env['DATABASE_URL'],
): PrismaClient {
  if (!connectionString) {
    throw new Error('DATABASE_URL não definida (veja backend/.env.example).');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
