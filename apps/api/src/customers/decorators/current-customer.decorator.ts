import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { BEHAVIOUR_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import type { AuthenticatedRequest } from '../../users/interfaces/users.interface';
import type { AuthenticatedCustomer } from '../interfaces/customers.interface';

export const CurrentCustomer = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedCustomer => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user || user.persona !== BEHAVIOUR_TYPE.CUSTOMER) {
      throw new DomainError(ERROR_CODE.AUTH_ROLE_NOT_ALLOWED, 'This is for customers only');
    }
    return { identityId: user.identityId, cognitoSub: user.cognitoSub, customerId: user.profileId };
  },
);
