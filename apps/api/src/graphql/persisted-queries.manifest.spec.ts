import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import manifest from './persisted-queries.manifest.json';

const operationsDir = join(__dirname, 'operations');
const operations = readdirSync(operationsDir)
  .filter((name) => name.endsWith('.graphql'))
  .map((name) => readFileSync(join(operationsDir, name), 'utf8').trim());

describe('persisted-queries manifest', () => {
  it('is up to date with the operation files (run `yarn graphql:manifest` if this fails)', () => {
    const expected = Object.fromEntries(
      operations.map((query) => [createHash('sha256').update(query).digest('hex'), query]),
    );
    expect(manifest).toEqual(expected);
  });
});
