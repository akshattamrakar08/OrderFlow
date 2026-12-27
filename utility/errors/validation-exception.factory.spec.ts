import { IsInt, IsString, Min, ValidateNested, validateSync } from 'class-validator';
import { ERROR_CODE } from './error.enum';
import { toSystemError } from './to-system-error';
import { validationExceptionFactory } from './validation-exception.factory';

class Address {
  @IsString()
  city!: string;
}

class Body {
  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  quantity!: number;

  @ValidateNested()
  address!: Address;
}

describe('validationExceptionFactory', () => {
  it('reports every failing field, including nested ones, with its path', () => {
    const body = Object.assign(new Body(), {
      quantity: 0,
      address: Object.assign(new Address(), {}),
    });
    const error = toSystemError(validationExceptionFactory(validateSync(body)));
    expect(error).toMatchObject({
      code: ERROR_CODE.VALIDATION_FAILED,
      status: 400,
      message: 'Request validation failed',
    });
    expect(error.details).toEqual(
      expect.arrayContaining([
        { field: 'name', message: 'name must be a string' },
        { field: 'quantity', message: 'quantity must not be less than 1' },
        { field: 'address.city', message: 'city must be a string' },
      ]),
    );
  });
});
