// Public surface of the Drizzle implementation. Nothing from `schema/`, `drizzle-orm`
// or `mysql2` is exported, so apps cannot depend on the ORM.
// A replacement implementation (e.g. datastore/prisma) must export the same names.
export { createDatabase } from './client';
export * from './interfaces/database.interface';
export * from './types/row.type';
export * from './types/transaction.type';
