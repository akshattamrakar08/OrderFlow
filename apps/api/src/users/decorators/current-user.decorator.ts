import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { DomainError, ERROR_CODE } from '@utility/errors';
import type { AuthenticatedRequest, SessionUser } from '../interfaces/users.interface';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) {
      throw new DomainError(ERROR_CODE.AUTH_TOKEN_MISSING, 'No signed-in user on this request');
    }
    return user;
  },
);
