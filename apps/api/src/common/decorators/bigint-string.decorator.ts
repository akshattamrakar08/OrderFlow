import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, TransformationType } from 'class-transformer';
import { Validate, ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';

const CANONICAL_UNSIGNED_INTEGER = /^(0|[1-9][0-9]*)$/;

/**
 * Request: a canonical non-negative integer string within Number.MAX_SAFE_INTEGER becomes a
 * number; anything else (including JSON numbers) becomes NaN, which validation rejects.
 */
export function parseBigIntString(value: unknown): number {
  if (typeof value === 'string' && CANONICAL_UNSIGNED_INTEGER.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) {
      return parsed;
    }
  }
  return Number.NaN;
}

@ValidatorConstraint({ name: 'isBigIntString', async: false })
class IsBigIntStringConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  }

  defaultMessage(): string {
    return `$property must be a non-negative integer string no larger than ${Number.MAX_SAFE_INTEGER}`;
  }
}

/**
 * For BIGINT ids and amounts: a number inside the app, a string on the wire.
 * Parses and validates requests; serializes responses (needs ClassSerializerInterceptor).
 */
export function BigIntString(): PropertyDecorator {
  return applyDecorators(
    ApiProperty({ type: String, pattern: '^(0|[1-9][0-9]*)$', example: '10000000000001' }),
    Transform(({ value, type }) =>
      type === TransformationType.CLASS_TO_PLAIN
        ? typeof value === 'number'
          ? String(value)
          : value
        : parseBigIntString(value),
    ),
    Validate(IsBigIntStringConstraint),
  );
}
