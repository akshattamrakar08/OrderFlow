import { DomainError, ERROR_CODE } from '@utility/errors';
import { IDENTITY_PROVIDER_FAILURE } from '../enums/auth.enum';
import { IdentityProviderError } from './identity-provider.error';

const CODE_BY_FAILURE: Record<IDENTITY_PROVIDER_FAILURE, ERROR_CODE> = {
  [IDENTITY_PROVIDER_FAILURE.USER_EXISTS]: ERROR_CODE.CONFLICT,
  [IDENTITY_PROVIDER_FAILURE.PASSWORD_REJECTED]: ERROR_CODE.VALIDATION_FAILED,
  [IDENTITY_PROVIDER_FAILURE.INVALID_CREDENTIALS]: ERROR_CODE.AUTH_INVALID_CREDENTIALS,
  [IDENTITY_PROVIDER_FAILURE.NOT_CONFIRMED]: ERROR_CODE.AUTH_ACCOUNT_NOT_CONFIRMED,
  [IDENTITY_PROVIDER_FAILURE.ACCOUNT_DISABLED]: ERROR_CODE.AUTH_ACCOUNT_DISABLED,
  [IDENTITY_PROVIDER_FAILURE.TOKEN_INVALID]: ERROR_CODE.AUTH_TOKEN_INVALID,
  [IDENTITY_PROVIDER_FAILURE.INVALID_INPUT]: ERROR_CODE.INVALID_REQUEST,
  [IDENTITY_PROVIDER_FAILURE.TOO_MANY_REQUESTS]: ERROR_CODE.TOO_MANY_REQUESTS,
  [IDENTITY_PROVIDER_FAILURE.UNAVAILABLE]: ERROR_CODE.SERVICE_UNAVAILABLE,
};

export function toDomainError(error: unknown, userExistsCode?: ERROR_CODE): unknown {
  if (!(error instanceof IdentityProviderError)) {
    return error;
  }
  if (error.failure === IDENTITY_PROVIDER_FAILURE.USER_EXISTS && userExistsCode) {
    return new DomainError(userExistsCode, error.message);
  }
  const details = error.detail ? [{ field: 'password', message: error.detail }] : undefined;
  return new DomainError(CODE_BY_FAILURE[error.failure], error.message, details);
}
