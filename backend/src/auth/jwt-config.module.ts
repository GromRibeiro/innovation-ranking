import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  JWT_CONFIG,
  resolveJwtConfig,
  type ResolvedJwtConfig,
} from './jwt.config';

/**
 * Resolve a configuração do JWT UMA vez (singleton): o mesmo segredo é usado
 * pelo JwtModule (assinatura/verificação) e pelo AuthService (validade).
 */
@Module({
  providers: [
    {
      provide: JWT_CONFIG,
      inject: [ConfigService],
      useFactory: (config: ConfigService): ResolvedJwtConfig => {
        const logger = new Logger('AuthModule');
        return resolveJwtConfig(
          {
            nodeEnv: config.get<string>('NODE_ENV'),
            secret: config.get<string>('JWT_SECRET'),
            expiresInSeconds: config.get<string>('JWT_EXPIRES_IN_SECONDS'),
          },
          (message) => logger.warn({ event: 'auth.jwt_config', message }),
        );
      },
    },
  ],
  exports: [JWT_CONFIG],
})
export class JwtConfigModule {}
