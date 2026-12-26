import { defineConfig } from 'drizzle-kit';

// Read-only tooling (`yarn db:studio`). Connects as the READ-ONLY user, so it cannot change data.
// The schema is applied by Liquibase (datastore/schema), never by drizzle-kit.
export default defineConfig({
  dialect: 'mysql',
  schema: './datastore/drizzle/schema/index.ts',
  dbCredentials: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_READONLY_USER ?? '',
    password: process.env.DB_READONLY_PASSWORD ?? '',
    database: process.env.DB_NAME ?? '',
  },
});
