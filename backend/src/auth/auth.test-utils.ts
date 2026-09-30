import type { ExecutionContext } from '@nestjs/common';
import type { RequestWithUser } from './request-user';

/** ExecutionContext HTTP falso para testes unitários de guards/decorators. */
export function httpContext(
  request: Partial<RequestWithUser>,
  handler: () => void = () => undefined,
  cls: new () => unknown = class {},
): ExecutionContext {
  // Mesmo objeto recebido (os guards anexam `user` nele).
  request.headers ??= {};
  const req = request as RequestWithUser;
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => cls,
  } as unknown as ExecutionContext;
}
