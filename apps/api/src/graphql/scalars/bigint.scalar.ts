import { CustomScalar, Scalar } from '@nestjs/graphql';
import { GraphQLError, Kind, ValueNode } from 'graphql';
import { isBigIntNumber, parseBigIntString } from '../../common/utils/bigint.util';

const INVALID_INPUT =
  'BigInt must be a non-negative integer string no larger than 9007199254740991';

/** BIGINT values: numbers inside the app, strings on the wire (same rules as @BigIntString). */
@Scalar('BigInt', () => Number)
export class BigIntScalar implements CustomScalar<string, number> {
  description = 'Non-negative integer carried as a string, e.g. "10000000000001"';

  serialize(value: unknown): string {
    if (!isBigIntNumber(value)) {
      throw new GraphQLError(`Cannot serialize ${String(value)} as BigInt`);
    }
    return String(value);
  }

  parseValue(value: unknown): number {
    const parsed = parseBigIntString(value);
    if (Number.isNaN(parsed)) {
      throw new GraphQLError(INVALID_INPUT);
    }
    return parsed;
  }

  parseLiteral(ast: ValueNode): number {
    if (ast.kind !== Kind.STRING) {
      throw new GraphQLError(INVALID_INPUT);
    }
    return this.parseValue(ast.value);
  }
}
