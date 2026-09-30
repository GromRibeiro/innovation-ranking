import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { ChangeIdeaStatusDto } from './dto/change-idea-status.dto';
import { CreateIdeaDto } from './dto/create-idea.dto';
import type { IdeaWithScoreEvent, MyIdea } from './ideas.types';
import { IdeasService } from './ideas.service';

/** Todas as rotas exigem JWT (401 sem token). */
@Controller('ideas')
@UseGuards(JwtAuthGuard)
export class IdeasController {
  constructor(private readonly ideasService: IdeasService) {}

  /** Ideias do usuário autenticado, mais recentes primeiro, com os pontos de cada uma. */
  @Get('mine')
  listMine(@CurrentUser() user: AuthenticatedUser): Promise<MyIdea[]> {
    return this.ideasService.listMine(user);
  }

  /**
   * Cria a ideia (SUBMITTED) em nome do usuário do token e gera IDEA_SUBMITTED
   * na mesma transação.
   */
  @Post()
  create(
    @Body() dto: CreateIdeaDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<IdeaWithScoreEvent> {
    return this.ideasService.create({
      authorId: user.id,
      title: dto.title,
      description: dto.description,
    });
  }

  /**
   * Fluxo de avaliação. ADMIN avança qualquer ideia com `justification`
   * obrigatória (400 sem ela) e auditoria IDEA_STATUS_CHANGE na mesma
   * transação. O autor (USER) só avança a própria ideia com
   * IDEA_SELF_REVIEW=true (simulação da demo); com a flag desligada, 403
   * SELF_REVIEW_DISABLED. Outro USER: 403 FORBIDDEN_IDEA.
   * Gera IDEA_APPROVED / IDEA_IMPLEMENTED quando aplicável.
   */
  @Patch(':id/status')
  changeStatus(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ChangeIdeaStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<IdeaWithScoreEvent> {
    return this.ideasService.changeStatus(
      { ideaId: id, status: dto.status, justification: dto.justification },
      user,
    );
  }
}
