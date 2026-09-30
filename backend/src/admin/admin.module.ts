import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { EventsModule } from '../events/events.module';
import { ScoringModule } from '../scoring/scoring.module';
import { UsersModule } from '../users/users.module';
import { AdminAuditLogsService } from './admin-audit-logs.service';
import { AdminScoresService } from './admin-scores.service';
import { AdminScoringRulesService } from './admin-scoring-rules.service';
import { AdminUsersRepository } from './admin-users.repository';
import { AdminUsersService } from './admin-users.service';
import { AdminController } from './admin.controller';

@Module({
  imports: [AuthModule, AuditModule, EventsModule, ScoringModule, UsersModule],
  controllers: [AdminController],
  providers: [
    AdminScoresService,
    AdminScoringRulesService,
    AdminAuditLogsService,
    AdminUsersService,
    AdminUsersRepository,
  ],
})
export class AdminModule {}
