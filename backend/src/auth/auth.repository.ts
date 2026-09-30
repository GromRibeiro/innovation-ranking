import { Injectable } from '@nestjs/common';
import { PT_BR_COLLATION } from '../common/text/search';
import { PrismaService } from '../prisma/prisma.service';
import type { LoginOption, LoginUser } from './auth.types';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Somente id, nome e papel: o e-mail nunca sai deste módulo. */
  findLoginUser(id: number): Promise<LoginUser | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, role: true },
    });
  }

  /**
   * Todos os usuários para o seletor do login mock, ordenados por nome em
   * pt-BR (collation ICU; o Prisma não expõe COLLATE no orderBy). Sem e-mail.
   */
  findLoginOptions(): Promise<LoginOption[]> {
    return this.prisma.$queryRaw<LoginOption[]>`
      SELECT u."id", u."name", u."department", u."role"::text AS "role"
      FROM "users" u
      ORDER BY u."name" COLLATE ${PT_BR_COLLATION}, u."id"`;
  }
}
