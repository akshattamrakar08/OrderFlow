// Builds the persisted-operation manifest: sha256(query text) -> query text.
// Every apps/api/src/graphql/operations/*.graphql file is one operation.
//   node scripts/generate-persisted-queries.mjs          write the manifest
//   node scripts/generate-persisted-queries.mjs --check  fail if it is out of date
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const operationsDir = 'apps/api/src/graphql/operations';
const manifestPath = 'apps/api/src/graphql/persisted-queries.manifest.json';

const manifest = {};
for (const file of readdirSync(operationsDir)
  .filter((name) => name.endsWith('.graphql'))
  .sort()) {
  const query = readFileSync(join(operationsDir, file), 'utf8').trim();
  manifest[createHash('sha256').update(query).digest('hex')] = query;
}
const json = `${JSON.stringify(manifest, null, 2)}\n`;

if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(manifestPath, 'utf8');
  } catch {
    // missing manifest counts as out of date
  }
  if (current !== json) {
    console.error('Persisted-query manifest is out of date. Run: yarn graphql:manifest');
    process.exit(1);
  }
} else {
  writeFileSync(manifestPath, json);
  console.log(`Wrote ${Object.keys(manifest).length} persisted operation(s) to ${manifestPath}`);
}
