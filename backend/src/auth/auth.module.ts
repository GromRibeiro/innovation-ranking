import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtConfigModule } from './jwt-config.module';
import { JWT_CONFIG, type ResolvedJwtConfig } from './jwt.config';
import { RolesGuard } from './roles.guard';

@Module({
  imports: [
    JwtConfigModule,
    JwtModule.registerAsync({
      imports: [JwtConfigModule],
      inject: [JWT_CONFIG],
      useFactory: (jwt: ResolvedJwtConfig) => ({
        secret: jwt.secret,
        signOptions: { algorithm: 'HS256', expiresIn: jwt.expiresInSeconds },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthRepository, AuthService, JwtAuthGuard, RolesGuard],
  exports: [AuthService, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
