/** Turns a string enum into the non-empty tuple Drizzle's `mysqlEnum` expects. */
export const enumValues = <T extends string>(enumObject: Record<string, T>): [T, ...T[]] =>
  Object.values(enumObject) as [T, ...T[]];
