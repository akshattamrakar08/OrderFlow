import type { ValidationError } from 'class-validator';
import { DomainError } from './domain.error';
import { ERROR_CODE } from './error.enum';
import type { ErrorDetail } from './system-error.interface';
import { VALIDATION_FAILED_MESSAGE } from './to-system-error';

function collectDetails(errors: ValidationError[], parent = ''): ErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({ field, message }));
    return [...own, ...collectDetails(error.children ?? [], field)];
  });
}

export function validationExceptionFactory(errors: ValidationError[]): DomainError {
  return new DomainError(
    ERROR_CODE.VALIDATION_FAILED,
    VALIDATION_FAILED_MESSAGE,
    collectDetails(errors),
  );
}
