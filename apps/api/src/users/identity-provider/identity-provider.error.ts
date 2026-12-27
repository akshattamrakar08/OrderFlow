import { IDENTITY_PROVIDER_FAILURE } from '../enums/auth.enum';

export class IdentityProviderError extends Error {
  constructor(
    readonly failure: IDENTITY_PROVIDER_FAILURE,
    readonly detail?: string,
    cause?: unknown,
  ) {
    super(`Identity provider failed: ${failure}`, { cause });
    this.name = IdentityProviderError.name;
  }
}
