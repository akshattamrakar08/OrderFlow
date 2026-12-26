import { defineConfig } from 'drizzle-kit';

// Used only for read-only tooling such as `yarn db:studio`.
// The schema is applied by Liquibase (datastore/schema), never by drizzle-kit.
export default defineConfig({
  dialect: 'mysql',
  schema: './datastore/drizzle/schema/index.ts',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
});
