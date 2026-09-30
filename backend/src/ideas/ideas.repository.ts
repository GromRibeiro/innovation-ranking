import { Injectable } from '@nestjs/common';
import type { UserRole } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import type { TransactionContext } from '../prisma/transaction';
import type { IdeaStatus } from '../scoring/scoring.types';
import type {
  CompletedClassification,
  FailedClassification,
  IdeaClassificationSource,
  IdeaRecord,
  IdeaStatusUpdate,
  MyIdeaRow,
  NewIdea,
} from './ideas.types';

const IDEA_SELECT = {
  id: true,
  authorId: true,
  title: true,
  description: true,
  status: true,
  submittedAt: true,
  approvedAt: true,
  implementedAt: true,
  rejectedAt: true,
  createdAt: true,
  updatedAt: true,
  category: true,
  summary: true,
  aiStatus: true,
  aiProvider: true,
  aiProcessedAt: true,
} as const;

@Injectable()
export class IdeasRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Papel do usuário (null se não existe): ADMIN não cria ideias. */
  async findUserRole(
    userId: number,
    tx: TransactionContext = this.prisma,
  ): Promise<UserRole | null> {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return user?.role ?? null;
  }

  create(tx: TransactionContext, data: NewIdea): Promise<IdeaRecord> {
    return tx.idea.create({
      data: {
        authorId: data.authorId,
        title: data.title,
        description: data.description,
        status: 'SUBMITTED',
        submittedAt: data.submittedAt,
        createdAt: data.submittedAt,
      },
      select: IDEA_SELECT,
    });
  }

  findById(
    id: number,
    tx: TransactionContext = this.prisma,
  ): Promise<IdeaRecord | null> {
    return tx.idea.findUnique({ where: { id }, select: IDEA_SELECT });
  }

  /**
   * Atualiza o status somente se a ideia ainda estiver em `expectedStatus`
   * (controle otimista de concorrência). Devolve null se outra requisição
   * mudou o status antes.
   */
  async updateStatusIfCurrent(
    tx: TransactionContext,
    id: number,
    expectedStatus: IdeaStatus,
    update: IdeaStatusUpdate,
  ): Promise<IdeaRecord | null> {
    const { count } = await tx.idea.updateMany({
      where: { id, status: expectedStatus },
      data: { status: update.status, ...update.dates },
    });
    if (count === 0) return null;
    return tx.idea.findUnique({ where: { id }, select: IDEA_SELECT });
  }

  /**
   * Ideias do autor, mais recentes primeiro (índice
   * ideas_author_id_submitted_at_idx), com os pontos de cada uma somados no
   * ledger (índice único parcial / FK idea_id de score_events).
   */
  async findByAuthorWithPoints(authorId: number): Promise<MyIdeaRow[]> {
    const ideas = await this.prisma.idea.findMany({
      where: { authorId },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        submittedAt: true,
        approvedAt: true,
        implementedAt: true,
        rejectedAt: true,
        category: true,
        summary: true,
        aiStatus: true,
        aiProvider: true,
        aiProcessedAt: true,
      },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    });
    if (ideas.length === 0) return [];
    const sums = await this.prisma.scoreEvent.groupBy({
      by: ['ideaId'],
      where: { ideaId: { in: ideas.map((i) => i.id) } },
      _sum: { points: true },
    });
    const pointsByIdea = new Map(
      sums.map((s) => [s.ideaId, s._sum.points ?? 0] as const),
    );
    return ideas.map((idea) => ({
      ...idea,
      points: pointsByIdea.get(idea.id) ?? 0,
    }));
  }

  /** Somente título e descrição: a classificação não lê dados do autor. */
  findClassificationSource(
    id: number,
  ): Promise<IdeaClassificationSource | null> {
    return this.prisma.idea.findUnique({
      where: { id },
      select: { id: true, title: true, description: true },
    });
  }

  /**
   * Ids das ideias ainda PENDING, mais antigas primeiro (índice parcial
   * ideas_ai_status_pending_created_at_idx).
   */
  async findPendingClassificationIds(limit: number): Promise<number[]> {
    const rows = await this.prisma.idea.findMany({
      where: { aiStatus: 'PENDING' },
      select: { id: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map((row) => row.id);
  }

  /**
   * PENDING → COMPLETED num único UPDATE (os quatro campos juntos, como exige
   * ideas_ai_state_chk). false se a ideia não está mais PENDING.
   */
  async saveClassification(
    id: number,
    result: CompletedClassification,
  ): Promise<boolean> {
    const { count } = await this.prisma.idea.updateMany({
      where: { id, aiStatus: 'PENDING' },
      data: {
        aiStatus: 'COMPLETED',
        category: result.category,
        summary: result.summary,
        aiProvider: result.provider,
        aiProcessedAt: result.processedAt,
      },
    });
    return count > 0;
  }

  /** PENDING → FAILED (category/summary continuam nulos). */
  async markClassificationFailed(
    id: number,
    failure: FailedClassification,
  ): Promise<boolean> {
    const { count } = await this.prisma.idea.updateMany({
      where: { id, aiStatus: 'PENDING' },
      data: {
        aiStatus: 'FAILED',
        aiProvider: failure.provider,
        aiProcessedAt: failure.processedAt,
      },
    });
    return count > 0;
  }
}
