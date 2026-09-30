import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PaginationQueryDto } from '../common/pagination/pagination-query.dto';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { UsersService } from './users.service';
import type { UserHistory } from './users.types';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** Histórico de pontuação: o próprio usuário ou qualquer um para ADMIN. */
  @Get(':id/history')
  getHistory(
    @Param('id', ParseIdPipe) id: number,
    @Query() query: PaginationQueryDto,
    @CurrentUser() requester: AuthenticatedUser,
  ): Promise<UserHistory> {
    return this.usersService.getHistory(
      { userId: id, page: query.page, pageSize: query.pageSize },
      requester,
    );
  }
}
