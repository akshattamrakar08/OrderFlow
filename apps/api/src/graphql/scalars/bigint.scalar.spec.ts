import { GraphQLError, Kind } from 'graphql';
import { BigIntScalar } from './bigint.scalar';

describe('BigIntScalar', () => {
  const scalar = new BigIntScalar();

  it('serializes a number as a string', () => {
    expect(scalar.serialize(10000000000001)).toBe('10000000000001');
  });

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 2, '10', null])(
    'refuses to serialize %p',
    (value) => {
      expect(() => scalar.serialize(value)).toThrow(GraphQLError);
    },
  );

  it('parses a canonical integer string from variables', () => {
    expect(scalar.parseValue('10000000000001')).toBe(10000000000001);
  });

  it.each([10, '-1', '1.5', '007', '', 'abc', String(Number.MAX_SAFE_INTEGER + 2)])(
    'rejects %p from variables',
    (value) => {
      expect(() => scalar.parseValue(value)).toThrow(GraphQLError);
    },
  );

  it('parses a string literal and rejects other literals', () => {
    expect(scalar.parseLiteral({ kind: Kind.STRING, value: '42' })).toBe(42);
    expect(() => scalar.parseLiteral({ kind: Kind.INT, value: '42' })).toThrow(GraphQLError);
  });
});
