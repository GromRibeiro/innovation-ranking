import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import type { LoginOption, LoginResult } from './auth.types';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * PÚBLICO e existe só por causa do login MOCK: alimenta o seletor de usuário
   * da tela de login. Sem e-mail. Em produção (SSO/OIDC) seria removido.
   */
  @Get('users')
  listLoginOptions(): Promise<LoginOption[]> {
    return this.authService.listLoginOptions();
  }

  /** Login MOCK (sem senha): devolve um JWT para o usuário informado. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto): Promise<LoginResult> {
    return this.authService.login(dto.userId);
  }
}
