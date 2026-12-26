import { buildSchema, parse, validate } from 'graphql';
import { depthLimitRule } from './depth-limit.rule';

const schema = buildSchema(`
  type Leaf { value: String }
  type Node { name: String, child: Node, leaf: Leaf }
  type Query { node: Node }
`);

const check = (query: string, maxDepth: number): string[] =>
  validate(schema, parse(query), [depthLimitRule(maxDepth)]).map((error) => error.message);

describe('depthLimitRule', () => {
  it('allows operations within the limit', () => {
    expect(check('{ node { name child { name } } }', 3)).toEqual([]);
  });

  it('rejects operations deeper than the limit', () => {
    expect(check('{ node { child { child { name } } } }', 3)).toEqual([
      'Operation depth 4 exceeds the limit of 3',
    ]);
  });

  it('counts depth through fragments', () => {
    const query = `
      { node { ...A } }
      fragment A on Node { child { ...B } }
      fragment B on Node { child { name } }
    `;
    expect(check(query, 3)).toHaveLength(1);
    expect(check(query, 4)).toEqual([]);
  });

  it('does not loop on cyclic fragments', () => {
    const query = `{ node { ...A } } fragment A on Node { child { ...A } }`;
    expect(() => check(query, 10)).not.toThrow();
  });

  it('ignores introspection fields', () => {
    expect(check('{ __schema { types { fields { type { name } } } } }', 1)).toEqual([]);
  });
});
