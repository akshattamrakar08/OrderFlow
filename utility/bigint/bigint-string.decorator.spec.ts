import { instanceToPlain, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BigIntString } from './bigint-string.decorator';

class SampleDto {
  @BigIntString()
  id!: number;
}

async function parse(input: unknown): Promise<{ id: number; valid: boolean }> {
  const dto = plainToInstance(SampleDto, { id: input });
  return { id: dto.id, valid: (await validate(dto)).length === 0 };
}

describe('BigIntString', () => {
  it('turns a canonical integer string into a number', async () => {
    await expect(parse('10000000000001')).resolves.toEqual({ id: 10000000000001, valid: true });
    await expect(parse('0')).resolves.toEqual({ id: 0, valid: true });
  });

  it.each([
    ['a JSON number', 10],
    ['a negative value', '-1'],
    ['a decimal', '1.5'],
    ['a leading zero', '007'],
    ['an empty string', ''],
    ['text', 'abc'],
    ['null', null],
    ['beyond the safe integer range', String(Number.MAX_SAFE_INTEGER + 2)],
  ])('rejects %s', async (_label, input) => {
    expect((await parse(input)).valid).toBe(false);
  });

  it('accepts the largest safe integer', async () => {
    const max = String(Number.MAX_SAFE_INTEGER);
    await expect(parse(max)).resolves.toEqual({ id: Number.MAX_SAFE_INTEGER, valid: true });
  });

  it('serializes a number as a string in responses', () => {
    const dto = Object.assign(new SampleDto(), { id: 10000000000001 });
    expect(instanceToPlain(dto)).toEqual({ id: '10000000000001' });
  });
});
