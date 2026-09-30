import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuditLogRecord } from '../audit/audit.types';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { Page } from '../common/pagination/pagination';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import type {
  AutomaticEventType,
  ScoringRuleDetails,
} from '../scoring/scoring.types';
import { AdminAuditLogsService } from './admin-audit-logs.service';
import { AdminScoresService } from './admin-scores.service';
import { AdminScoringRulesService } from './admin-scoring-rules.service';
import { AdminUsersService } from './admin-users.service';
import type {
  AdjustmentResult,
  AdminUserSummary,
  ReversalResult,
  ScoringRuleUpdateResult,
} from './admin.types';
import {
  AdjustScoreDto,
  AdminUsersQueryDto,
  AuditLogsQueryDto,
  RevertEventDto,
  UpdateScoringRuleDto,
} from './dto/admin.dto';
import { ParseAutomaticEventTypePipe } from './parse-event-type.pipe';

/**
 * Área administrativa: toda rota exige JWT (401) com papel ADMIN (403).
 * Mutações exigem `justification` (>= 10 caracteres) e geram auditoria; o
 * ator é sempre o admin do token (nunca vem do body).
 */
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly scores: AdminScoresService,
    private readonly rules: AdminScoringRulesService,
    private readonly auditLogs: AdminAuditLogsService,
    private readonly users: AdminUsersService,
  ) {}

  /** Usuários com e-mail e total de pontos; busca por nome, e-mail ou departamento. */
  @Get('users')
  listUsers(
    @Query() query: AdminUsersQueryDto,
  ): Promise<Page<AdminUserSummary>> {
    return this.users.list({
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get('scoring-rules')
  listScoringRules(): Promise<ScoringRuleDetails[]> {
    return this.rules.list();
  }

  @Put('scoring-rules/:eventType')
  updateScoringRule(
    @Param('eventType', ParseAutomaticEventTypePipe)
    eventType: AutomaticEventType,
    @Body() dto: UpdateScoringRuleDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ScoringRuleUpdateResult> {
    return this.rules.update(
      { eventType, points: dto.points, justification: dto.justification },
      actor,
    );
  }

  @Post('users/:id/adjustments')
  adjustScore(
    @Param('id', ParseIdPipe) userId: number,
    @Body() dto: AdjustScoreDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdjustmentResult> {
    return this.scores.adjust(
      { userId, points: dto.points, justification: dto.justification },
      actor,
    );
  }

  @Post('events/:id/revert')
  revertEvent(
    @Param('id', ParseIdPipe) eventId: number,
    @Body() dto: RevertEventDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ReversalResult> {
    return this.scores.revert(
      { eventId, justification: dto.justification },
      actor,
    );
  }

  @Get('audit-logs')
  listAuditLogs(
    @Query() query: AuditLogsQueryDto,
  ): Promise<Page<AuditLogRecord>> {
    return this.auditLogs.list({
      action: query.action,
      targetType: query.targetType,
      targetId: query.targetId,
      from: query.from,
      to: query.to,
      page: query.page,
      pageSize: query.pageSize,
    });
  }
}
