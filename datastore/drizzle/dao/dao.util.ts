import type { ResultSetHeader } from 'mysql2';

export function softDeleteValues(actorId: number): {
  deletedAt: Date;
  deletedBy: number;
  updatedBy: number;
} {
  return { deletedAt: new Date(), deletedBy: actorId, updatedBy: actorId };
}

export function affectedRows(result: ResultSetHeader | ResultSetHeader[]): number {
  return (Array.isArray(result) ? result[0] : result).affectedRows;
}
