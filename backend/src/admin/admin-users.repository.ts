import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PT_BR_COLLATION, unaccentedLower } from '../common/text/search';
import { PrismaService } from '../prisma/prisma.service';
import type { AdminUserSummary } from './admin.types';

interface CountSqlRow {
  total: number;
}

/**
 * Leitura da lista de usuários do admin. SQL cru porque o Prisma não expõe
 * COLLATE no orderBy nem funções (translate/lower) no filtro.
 */
@Injectable()
export class AdminUsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Página de usuários ordenada por nome (pt-BR) com o total de pontos do
   * agregado. `pattern` é um padrão LIKE já normalizado (minúsculo, sem
   * acento, curingas escapados) ou null para listar todos.
   */
  async findPage(
    pattern: string | null,
    skip: number,
    take: number,
  ): Promise<{ items: AdminUserSummary[]; total: number }> {
    const where = searchFilter(pattern);
    const [items, count] = await Promise.all([
      this.prisma.$queryRaw<AdminUserSummary[]>`
        SELECT u."id", u."name", u."email", u."department", u."role"::text AS "role",
               COALESCE(s."total_points", 0)::int AS "totalPoints"
        FROM "users" u
        LEFT JOIN (
          SELECT m."user_id", SUM(m."total_points") AS "total_points"
          FROM "user_monthly_scores" m
          GROUP BY m."user_id"
        ) s ON s."user_id" = u."id"
        ${where}
        ORDER BY u."name" COLLATE ${PT_BR_COLLATION}, u."id"
        OFFSET ${skip} LIMIT ${take}`,
      this.prisma.$queryRaw<CountSqlRow[]>`
        SELECT COUNT(*)::int AS "total" FROM "users" u ${where}`,
    ]);
    return { items, total: count[0]?.total ?? 0 };
  }
}

function searchFilter(pattern: string | null): Prisma.Sql {
  if (pattern === null) return Prisma.empty;
  return Prisma.sql`WHERE ${unaccentedLower(Prisma.raw('u."name"'))} LIKE ${pattern}
     OR ${unaccentedLower(Prisma.raw('u."email"'))} LIKE ${pattern}
     OR ${unaccentedLower(Prisma.raw('u."department"'))} LIKE ${pattern}`;
}
